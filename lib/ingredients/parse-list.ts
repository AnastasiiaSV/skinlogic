import { isDash, normalizeIngredientName } from "./normalize";

// "Ingredients:", "Ingredient :", "Active ingredients:", "Inactive ingredient:".
// Kept small and without nested quantifiers: the text comes from the user.
const SECTION_HEADER = /\b(?:(?:in)?active\s+)?ingredients?\s*:/i;

// Comma, semicolon, bullet, middle dot, fullwidth comma and ideographic comma
// (CJK labels). Only the ASCII comma can be part of a number. "/" is never a
// separator: "Caprylic/Capric Triglyceride" is a single name.
const SEPARATORS: ReadonlySet<string> = new Set([
  ",",
  ";",
  "\u2022",
  "\u00B7",
  "\uFF0C",
  "\u3001",
]);

const OPENER_BY_CLOSER: ReadonlyMap<string, string> = new Map([
  [")", "("],
  ["]", "["],
]);

/**
 * Splits the ingredient list from a label into names, in label order.
 *
 * Names keep their spelling (case, footnote marks): it is the label the user
 * reviews and corrects. Names that normalize to "" are dropped, and so are
 * repeats of the same normalized name; the first spelling wins.
 *
 * Known limitations:
 * - "May contain" and "+/-" sections are not treated separately.
 * - In mixed text ("Aqua, Glycerin\nRetinol") lines are joined into
 *   "Glycerin Retinol"; the user sees it when reviewing the list.
 * - Text length and the number of names are limited by the Server Action's
 *   Zod schema, not here.
 */
export function parseIngredientList(text: string): string[] {
  const names = text.split(SECTION_HEADER).flatMap(parseSection);

  return dropEmptyAndRepeated(names);
}

function parseSection(rawSection: string): string[] {
  const section = removeFinalPeriod(rawSection.trim());

  // A separator inside brackets belongs to the name: "Parfum (Limonene,
  // Linalool)". With unbalanced brackets that rule is dropped for the whole
  // section: an unclosed "(" would otherwise swallow the rest of the list,
  // actives included, into one name.
  const respectBrackets = hasBalancedBrackets(section);
  const commasInNumbers = findCommasInNumbers(section);

  const separatorPoints = findSplitPoints(
    section,
    respectBrackets,
    (index) =>
      SEPARATORS.has(section.charAt(index)) && !commasInNumbers.has(index),
  );

  // With separators present, a line break is a wrapped line of a long list
  // and the whitespace cleanup turns it into a space. Without any, the list
  // is one name per line, and the line break is the separator.
  const splitPoints =
    separatorPoints.length > 0
      ? separatorPoints
      : findSplitPoints(section, respectBrackets, (index) =>
          isLineBreak(section.charAt(index)),
        );

  return splitAt(section, splitPoints).map(cleanName);
}

function removeFinalPeriod(section: string): string {
  return section.endsWith(".") ? section.slice(0, -1) : section;
}

function hasBalancedBrackets(text: string): boolean {
  const openers: string[] = [];

  for (const char of text) {
    if (char === "(" || char === "[") {
      openers.push(char);
      continue;
    }

    const opener = OPENER_BY_CLOSER.get(char);
    if (opener !== undefined && openers.pop() !== opener) {
      return false;
    }
  }

  return openers.length === 0;
}

/**
 * A comma inside a number is not a separator: "1,2-Hexanediol",
 * "2-Bromo-2-Nitropropane-1,3-Diol", "Retinol 0,3%". That is a run of digit
 * groups joined by commas with no spaces, followed by a dash ("-", or any
 * other dash that normalization folds into "-", as OCR and copy-paste leave
 * them) or by "%" (spaces allowed before "%"). "CI 77491,77492" has neither, so it is split.
 *
 * Every comma of one run gets the same answer, so each run is read once and
 * the pass stays linear even on input like "1,1,1,...".
 */
function findCommasInNumbers(text: string): Set<number> {
  const commas = new Set<number>();
  let index = 0;

  while (index < text.length) {
    if (!isDigit(text.charAt(index))) {
      index++;
      continue;
    }

    const runCommas: number[] = [];
    let end = skipDigits(text, index);
    while (text.charAt(end) === "," && isDigit(text.charAt(end + 1))) {
      runCommas.push(end);
      end = skipDigits(text, end + 1);
    }

    if (isFollowedByDashOrPercent(text, end)) {
      for (const comma of runCommas) {
        commas.add(comma);
      }
    }
    index = end;
  }

  return commas;
}

function isFollowedByDashOrPercent(text: string, index: number): boolean {
  if (isDash(text.charAt(index))) {
    return true;
  }

  let next = index;
  while (isInlineSpace(text.charAt(next))) {
    next++;
  }
  return text.charAt(next) === "%";
}

function findSplitPoints(
  text: string,
  respectBrackets: boolean,
  isSplitPoint: (index: number) => boolean,
): number[] {
  const points: number[] = [];
  let depth = 0;

  for (let index = 0; index < text.length; index++) {
    const char = text.charAt(index);

    if (respectBrackets && (char === "(" || char === "[")) {
      depth++;
    } else if (respectBrackets && (char === ")" || char === "]")) {
      depth--;
    } else if (depth === 0 && isSplitPoint(index)) {
      points.push(index);
    }
  }

  return points;
}

function splitAt(text: string, points: readonly number[]): string[] {
  const pieces: string[] = [];
  let start = 0;

  for (const point of points) {
    pieces.push(text.slice(start, point));
    start = point + 1;
  }
  pieces.push(text.slice(start));

  return pieces;
}

function cleanName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

function dropEmptyAndRepeated(names: readonly string[]): string[] {
  const seen = new Set<string>();
  const kept: string[] = [];

  for (const name of names) {
    const normalized = normalizeIngredientName(name);
    if (normalized === "" || seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    kept.push(name);
  }

  return kept;
}

function skipDigits(text: string, start: number): number {
  let index = start;
  while (isDigit(text.charAt(index))) {
    index++;
  }
  return index;
}

// charAt returns "" past the end, which none of these predicates accept.
function isDigit(char: string): boolean {
  return char >= "0" && char <= "9";
}

function isInlineSpace(char: string): boolean {
  return /[^\S\r\n]/.test(char);
}

function isLineBreak(char: string): boolean {
  return char === "\n" || char === "\r";
}
