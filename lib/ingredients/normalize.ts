// Footnote and trademark marks, plus invisible characters that OCR and
// copy-paste leave inside words: soft hyphen, zero-width space / non-joiner /
// joiner, word joiner.
const MARKS_AND_INVISIBLES = /[*†‡®™©­​-‍⁠]/g;

// Hyphen, non-breaking hyphen, figure dash, en dash, em dash, horizontal bar,
// minus sign.
const DASHES = /[‐-―−]/g;

/**
 * The form in which ingredient names are stored in ingredient_aliases and compared.
 * Must satisfy the CHECK on that table: lowercase, no spaces around the name.
 *
 * A change here changes ingredient hashes: see INGREDIENTS_HASH_VERSION in ./hash.ts.
 */
export function normalizeIngredientName(name: string): string {
  return (
    name
      // Before NFKC, which would turn "™" into the letters "TM".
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
