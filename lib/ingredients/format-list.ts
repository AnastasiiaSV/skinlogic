/**
 * The reviewed names as one text, for going back from review to the text
 * field. Joined with ", " rather than line breaks: in a list that has any
 * separator, the parser reads line breaks as spaces, so one comma typed into a
 * line-per-name list would merge every name into one.
 *
 * Parsing the result gives the same names back, except where the parser could
 * not split them in the first place (see the test for a known case).
 */
export function formatIngredientList(labels: readonly string[]): string {
  return labels.join(", ");
}
