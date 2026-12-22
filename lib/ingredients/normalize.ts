// Removed before NFKC, which would otherwise make them indistinguishable from
// text that belongs to the name:
// - footnote and trademark marks: NFKC turns "™" into the letters "TM";
// - superscript digits, used as footnotes on labels: NFKC turns "Glycerin¹"
//   into "glycerin1", and an ordinary digit must stay ("Copper Tripeptide-1");
// - the fullwidth asterisk: NFKC turns it into "*" only after the asterisks
//   have already been removed;
// - invisible characters that OCR and copy-paste leave inside words: soft
//   hyphen, zero-width space / non-joiner / joiner, word joiner.
const MARKS_AND_INVISIBLES =
  /[*†‡®™©\uFF0A\u2070\u00B9\u00B2\u00B3\u2074-\u2079\u00AD\u200B-\u200D\u2060]/g;

// Hyphen-minus, hyphen, non-breaking hyphen, figure dash, en dash, em dash,
// horizontal bar, minus sign: everything the dash step writes as "-".
// The one definition of a dash, shared with the list parser through isDash.
// No g flag: .test() on a global regex keeps lastIndex between calls.
const DASH = /[-\u2010-\u2015\u2212]/;
const DASHES = new RegExp(DASH.source, "g");

/** True for a single character that normalizeIngredientName turns into "-". */
export function isDash(char: string): boolean {
  return char.length === 1 && DASH.test(char);
}

/**
 * The form in which ingredient names are stored in ingredient_aliases and compared.
 * Must satisfy the CHECK on that table: lowercase, no spaces around the name.
 *
 * A change here changes ingredient hashes: see INGREDIENTS_HASH_VERSION in ./hash.ts.
 */
export function normalizeIngredientName(name: string): string {
  return (
    name
      // Must run before NFKC: see MARKS_AND_INVISIBLES.
      .replace(MARKS_AND_INVISIBLES, "")
      // Folds compatibility forms into plain ones: fullwidth letters, no-break
      // and other exotic spaces, ligatures.
      .normalize("NFKC")
      // After NFKC, which turns the non-breaking hyphen U+2011 into U+2010.
      .replace(DASHES, "-")
      .trim()
      .replace(/\s+/g, " ")
      .toLowerCase()
  );
}
