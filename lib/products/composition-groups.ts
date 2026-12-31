import { ingredientGroup } from "@/lib/ingredients/display";
import type { IngredientFunction } from "@/lib/ingredients/functions";

// The sections of a product page, in the order they are shown. A section is a
// way to read a composition, not a finding: nothing here says good or bad.
export const COMPOSITION_GROUPS = [
  "actives",
  "hydrating",
  "potentialIrritants",
  "fragrance",
  "noData",
  "other",
] as const;

export type CompositionGroupCode = (typeof COMPOSITION_GROUPS)[number];

/** What grouping needs from one row of a composition. */
export interface CompositionRow {
  position: number;
  /** null = the name is not in our database ("No data"). */
  ingredient: {
    activeClass: { name: string } | null;
    isFragrance: boolean;
    isPotentialIrritant: boolean;
    functions: readonly IngredientFunction[];
  } | null;
}

export interface CompositionGroup<Row> {
  code: CompositionGroupCode;
  rows: Row[];
}

/**
 * Splits a composition into the page's sections. Every row lands in exactly
 * one section; rows keep label order inside it; empty sections are left out.
 *
 * Generic over the row so the page gets its own rows back, with the label and
 * the description it needs to render them.
 */
export function groupComposition<Row extends CompositionRow>(
  rows: readonly Row[],
): CompositionGroup<Row>[] {
  const byGroup = new Map<CompositionGroupCode, Row[]>();

  for (const row of rows.toSorted((a, b) => a.position - b.position)) {
    const code = compositionGroupOf(row);
    const groupRows = byGroup.get(code);
    if (groupRows === undefined) {
      byGroup.set(code, [row]);
    } else {
      groupRows.push(row);
    }
  }

  return COMPOSITION_GROUPS.flatMap((code) => {
    const groupRows = byGroup.get(code);
    return groupRows === undefined ? [] : [{ code, rows: groupRows }];
  });
}

function compositionGroupOf(row: CompositionRow): CompositionGroupCode {
  if (row.ingredient === null) {
    return "noData";
  }

  // The same group as the encyclopedia badge, so a product page never files
  // an ingredient differently from its own page. "Hydrating" only applies to
  // ingredients without a group: Lactic Acid is a humectant too, but it is an
  // active first.
  const group = ingredientGroup(row.ingredient);
  switch (group?.kind) {
    case "activeClass":
      return "actives";
    case "potentialIrritant":
      return "potentialIrritants";
    case "fragrance":
      return "fragrance";
    case undefined:
      return row.ingredient.functions.includes("humectant")
        ? "hydrating"
        : "other";
  }
}
