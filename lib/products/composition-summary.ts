/** What summarizing needs from one row of a composition. */
export interface SummaryRow {
  position: number;
  /** null = the name is not in our database ("No data"). */
  ingredient: { activeClass: { name: string } | null } | null;
}

export interface CompositionSummary {
  ingredientCount: number;
  noDataCount: number;
  /** Active class names, each once, in the order they first appear on the label. */
  activeClasses: string[];
}

/**
 * The counts and active classes of a composition, shared by the shelf card and
 * the product page so both show the same numbers. Facts only: nothing here
 * rates the product.
 */
export function summarizeComposition(
  rows: readonly SummaryRow[],
): CompositionSummary {
  const activeClasses = new Set<string>();
  let noDataCount = 0;

  for (const { ingredient } of rows.toSorted(
    (a, b) => a.position - b.position,
  )) {
    if (ingredient === null) {
      noDataCount++;
    } else if (ingredient.activeClass !== null) {
      // A Set keeps insertion order, so the first appearance on the label wins.
      activeClasses.add(ingredient.activeClass.name);
    }
  }

  return {
    ingredientCount: rows.length,
    noDataCount,
    activeClasses: [...activeClasses],
  };
}
