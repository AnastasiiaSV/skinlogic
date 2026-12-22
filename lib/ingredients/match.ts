import { normalizeIngredientName } from "./normalize";

// How a name from a label is linked to an ingredient. The rules run in order,
// the first one that finds an ingredient wins, and anything else is "No data".
//
// Where the line is: a wrong link is worse than "No data". The user sees
// "No data" in review and can fix it; a wrong link looks like a fact and feeds
// the routine check. So there is no fuzzy matching and no splitting on "/":
// "Dimethicone/Vinyl Dimethicone Crosspolymer" is not dimethicone.
// Rules 2 and 3 still go beyond an exact match, because a missed active is a
// missed conflict (ADR 0006): "Retinol 0,3%" has to be retinol.

// A percentage, with "." or "," as the decimal separator: "0,3%", "2 %".
// The lookbehind starts a match only at the first digit of a number, so a long
// run of digits is not retried from every position.
const PERCENTAGE = /(?<!\d)\d+(?:[.,]\d+)?\s*%/g;

// A group in brackets after a space: "Retinol (Vitamin A)". Without the space
// the brackets are part of the name: "Poly(Glycolic Acid)" is another
// substance, not glycolic acid. Nested brackets are not a group.
const BRACKET_GROUP = / \(([^()]*)\)/g;

interface LookupSteps {
  /** Rule 1: the normalized label. "Aqua (Water)" is an alias by itself. */
  exact: string;
  /** Rule 2: without percentages. */
  withoutPercentages: string;
  /** Rule 3a: rule 2's name without its bracket groups. */
  outsideBrackets: string;
  /** Rule 3b: the content of each group, whole, not split on commas. */
  insideBrackets: string[];
}

function getLookupSteps(label: string): LookupSteps {
  const exact = normalizeIngredientName(label);
  const withoutPercentages = collapseSpaces(exact.replace(PERCENTAGE, ""));

  return {
    exact,
    withoutPercentages,
    outsideBrackets: collapseSpaces(
      withoutPercentages.replace(BRACKET_GROUP, " "),
    ),
    insideBrackets: Array.from(
      withoutPercentages.matchAll(BRACKET_GROUP),
      (match) => collapseSpaces(match[1] ?? ""),
    ),
  };
}

/**
 * Every normalized name the label can be matched by: the aliases to fetch
 * before calling findIngredient.
 */
export function getLookupNames(label: string): string[] {
  const steps = getLookupSteps(label);
  const names = new Set([
    steps.exact,
    steps.withoutPercentages,
    steps.outsideBrackets,
    ...steps.insideBrackets,
  ]);
  names.delete("");

  return [...names];
}

/**
 * The ingredient the label names, or null for "No data". `byAlias` maps a
 * normalized alias to its ingredient; it needs only the names that
 * getLookupNames returns for this label.
 */
export function findIngredient<T extends { id: unknown }>(
  label: string,
  byAlias: ReadonlyMap<string, T>,
): T | null {
  const steps = getLookupSteps(label);

  // Rule 3a comes before the content of the brackets: in INCI the name
  // outside them names the ingredient, and the brackets hold a clarification
  // or the composition. "Retinol (Squalane)" stays retinol, and
  // "Parfum (Limonene)" stays fragrance.
  const named =
    byAlias.get(steps.exact) ??
    byAlias.get(steps.withoutPercentages) ??
    byAlias.get(steps.outsideBrackets);
  if (named !== undefined) {
    return named;
  }

  // Rule 3b, only when the name outside the brackets is unknown or ambiguous:
  // "Vitamin C (Ascorbic Acid)". Groups that lead to different ingredients
  // mean the label names several things, and picking one would be a guess.
  return findSingleIngredient(steps.insideBrackets, byAlias);
}

function findSingleIngredient<T extends { id: unknown }>(
  names: readonly string[],
  byAlias: ReadonlyMap<string, T>,
): T | null {
  let found: T | null = null;

  for (const name of names) {
    const ingredient = byAlias.get(name);
    if (ingredient === undefined) {
      continue;
    }
    if (found !== null && found.id !== ingredient.id) {
      return null;
    }
    found = ingredient;
  }

  return found;
}

function collapseSpaces(name: string): string {
  return name.replace(/\s+/g, " ").trim();
}
