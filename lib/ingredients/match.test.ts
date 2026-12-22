import { describe, expect, it } from "vitest";

import { findIngredient, getLookupNames } from "@/lib/ingredients/match";
import { parseIngredientList } from "@/lib/ingredients/parse-list";
import { activeClasses } from "@/seed/data/active-classes";
import { ingredients } from "@/seed/data/ingredients";
import { collectAliases, parseSeed } from "@/seed/schema";

// The real seed without a database: the same aliases the query reads. Seed
// ingredients have no database ids yet, so the slug stands in for the id.
const seed = parseSeed({ activeClasses, ingredients });
const bySeedAlias = new Map(
  seed.ingredients.flatMap((ingredient) =>
    collectAliases(ingredient).map(
      ({ alias }) => [alias, { id: ingredient.slug }] as const,
    ),
  ),
);

function matchSlug(label: string): string | null {
  return findIngredient(label, bySeedAlias)?.id ?? null;
}

const cases: { label: string; slug: string | null }[] = [
  { label: "AQUA (Water)", slug: "water" },
  { label: "Glycolic Acid*", slug: "glycolic-acid" },
  { label: "Copper Tripeptide\u20131", slug: "copper-tripeptide-1" },
  { label: "1,3-Butylene Glycol", slug: "butylene-glycol" },
  { label: "Retinol 0,3%", slug: "retinol" },
  { label: "Salicylic Acid (2%)", slug: "salicylic-acid" },
  { label: "2% Salicylic Acid", slug: "salicylic-acid" },
  { label: "Retinol (Vitamin A)", slug: "retinol" },
  { label: "Vitamin C (Ascorbic Acid)", slug: "ascorbic-acid" },
  { label: "Vitamin B3 (Niacinamide)", slug: "niacinamide" },
  { label: "Parfum (Limonene, Linalool)", slug: "fragrance" },
  { label: "Parfum (Limonene)", slug: "fragrance" },
  { label: "Retinol (Squalane)", slug: "retinol" },
  { label: "Tocopherol (Vitamin E Acetate)", slug: "tocopherol" },
  { label: "Vitamin Complex (Retinol) (Niacinamide)", slug: null },
  { label: "Vitamin Complex (Retinol, Niacinamide)", slug: null },
  { label: "Vitamin E", slug: null },
  { label: "Dimethicone/Vinyl Dimethicone Crosspolymer", slug: null },
  { label: "Poly(Glycolic Acid)", slug: null },
  { label: "Unknown Extract", slug: null },
];

describe("findIngredient", () => {
  it.each(cases)("matches $label to $slug", ({ label, slug }) => {
    expect(matchSlug(label)).toBe(slug);
  });
});

describe("getLookupNames", () => {
  // The query fetches only these aliases, so they must be enough for
  // findIngredient to reach the same answer as with every alias at hand.
  it.each(cases)("is enough to match $label", ({ label, slug }) => {
    const fetched = new Map(
      getLookupNames(label).flatMap((name) => {
        const ingredient = bySeedAlias.get(name);
        return ingredient === undefined ? [] : [[name, ingredient] as const];
      }),
    );

    expect(findIngredient(label, fetched)?.id ?? null).toBe(slug);
  });

  it("returns the names of every rule without repeats or empty names", () => {
    expect(getLookupNames("Vitamin C 10% (Ascorbic Acid) (*)")).toEqual([
      "vitamin c 10% (ascorbic acid) ()",
      "vitamin c (ascorbic acid) ()",
      "vitamin c",
      "ascorbic acid",
    ]);
  });
});

describe("parseIngredientList with findIngredient", () => {
  it("links a realistic label, active included, and leaves the unknown name as No data", () => {
    const labels = parseIngredientList(
      "INGREDIENTS: Aqua (Water), Glycerin, Retinol 0,3%, Niacinamide, " +
        "Mystery Botanical Extract, Parfum (Limonene, Linalool).",
    );

    expect(labels.map((label) => [label, matchSlug(label)])).toEqual([
      ["Aqua (Water)", "water"],
      ["Glycerin", "glycerin"],
      ["Retinol 0,3%", "retinol"],
      ["Niacinamide", "niacinamide"],
      ["Mystery Botanical Extract", null],
      ["Parfum (Limonene, Linalool)", "fragrance"],
    ]);
  });
});
