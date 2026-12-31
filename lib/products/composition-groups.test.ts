import { describe, expect, it } from "vitest";

import type { IngredientFunction } from "@/lib/ingredients/functions";

import {
  COMPOSITION_GROUPS,
  type CompositionRow,
  groupComposition,
} from "./composition-groups";

type Ingredient = NonNullable<CompositionRow["ingredient"]>;

interface TestRow extends CompositionRow {
  label: string;
}

const plain: Ingredient = {
  activeClass: null,
  isFragrance: false,
  isPotentialIrritant: false,
  functions: [],
};

function row(
  position: number,
  label: string,
  ingredient: Partial<Ingredient> | null,
): TestRow {
  return {
    position,
    label,
    ingredient: ingredient === null ? null : { ...plain, ...ingredient },
  };
}

const humectant: IngredientFunction[] = ["humectant"];

function labelsByGroup(rows: TestRow[]) {
  return groupComposition(rows).map((group) => ({
    code: group.code,
    labels: group.rows.map((r) => r.label),
  }));
}

describe("groupComposition", () => {
  it.each([
    {
      code: "actives",
      row: row(1, "Retinol", { activeClass: { name: "Retinoid" } }),
    },
    { code: "hydrating", row: row(1, "Glycerin", { functions: humectant }) },
    {
      code: "potentialIrritants",
      row: row(1, "Alcohol Denat.", { isPotentialIrritant: true }),
    },
    { code: "fragrance", row: row(1, "Parfum", { isFragrance: true }) },
    { code: "noData", row: row(1, "Mystery Extract", null) },
    { code: "other", row: row(1, "Dimethicone", { functions: ["emollient"] }) },
  ])("files $row.label under $code", ({ code, row }) => {
    expect(labelsByGroup([row])).toEqual([{ code, labels: [row.label] }]);
  });

  it("files an active that is also a humectant under actives", () => {
    const lacticAcid = row(1, "Lactic Acid", {
      activeClass: { name: "AHA" },
      functions: ["exfoliant", "humectant"],
    });

    expect(labelsByGroup([lacticAcid])).toEqual([
      { code: "actives", labels: ["Lactic Acid"] },
    ]);
  });

  it("files a humectant flagged as a potential irritant under potential irritants", () => {
    const propanediol = row(1, "Propanediol", {
      functions: humectant,
      isPotentialIrritant: true,
    });

    expect(labelsByGroup([propanediol])).toEqual([
      { code: "potentialIrritants", labels: ["Propanediol"] },
    ]);
  });

  it("orders groups as on the page and keeps label order inside each", () => {
    // Positions out of order on purpose: label order comes from position,
    // not from the order the rows arrive in.
    const rows = [
      row(7, "Linalool", { isFragrance: true }),
      row(1, "Aqua", { functions: ["solvent"] }),
      row(5, "Mystery Extract", null),
      row(2, "Glycerin", { functions: humectant }),
      row(6, "Niacinamide", { activeClass: { name: "Niacinamide" } }),
      row(3, "Retinol", { activeClass: { name: "Retinoid" } }),
      row(8, "Parfum", { isFragrance: true }),
      row(4, "Alcohol Denat.", { isPotentialIrritant: true }),
      row(9, "Unknown Oil", null),
    ];

    const groups = labelsByGroup(rows);

    expect(groups).toEqual([
      { code: "actives", labels: ["Retinol", "Niacinamide"] },
      { code: "hydrating", labels: ["Glycerin"] },
      { code: "potentialIrritants", labels: ["Alcohol Denat."] },
      { code: "fragrance", labels: ["Linalool", "Parfum"] },
      { code: "noData", labels: ["Mystery Extract", "Unknown Oil"] },
      { code: "other", labels: ["Aqua"] },
    ]);
    expect(groups.map((group) => group.code)).toEqual(COMPOSITION_GROUPS);
  });

  it("puts every row in exactly one group", () => {
    const rows = [
      row(1, "Aqua", { functions: ["solvent"] }),
      row(2, "Glycerin", { functions: humectant }),
      row(3, "Mystery Extract", null),
    ];

    const grouped = groupComposition(rows).flatMap((group) => group.rows);

    expect(grouped).toHaveLength(rows.length);
    expect(new Set(grouped)).toEqual(new Set(rows));
  });

  it("leaves out empty groups", () => {
    const rows = [row(1, "Aqua", { functions: ["solvent"] })];

    expect(groupComposition(rows).map((group) => group.code)).toEqual([
      "other",
    ]);
  });

  it("returns no groups for an empty composition", () => {
    expect(groupComposition([])).toEqual([]);
  });

  it("keeps two label names of one ingredient as two rows", () => {
    // "Aqua" and "Water" both matched to the same ingredient.
    const water = { functions: ["solvent"] } satisfies Partial<Ingredient>;
    const rows = [row(1, "Aqua", water), row(4, "Water", water)];

    expect(labelsByGroup(rows)).toEqual([
      { code: "other", labels: ["Aqua", "Water"] },
    ]);
  });

  it("returns the caller's own rows", () => {
    const aqua = row(1, "Aqua", { functions: ["solvent"] });

    expect(groupComposition([aqua])[0]?.rows[0]).toBe(aqua);
  });
});
