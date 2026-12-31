import { describe, expect, it } from "vitest";

import { type SummaryRow, summarizeComposition } from "./composition-summary";

function known(
  position: number,
  activeClass: string | null = null,
): SummaryRow {
  return {
    position,
    ingredient: {
      activeClass: activeClass === null ? null : { name: activeClass },
    },
  };
}

function noData(position: number): SummaryRow {
  return { position, ingredient: null };
}

describe("summarizeComposition", () => {
  it("counts every row, including the ones with no data", () => {
    const summary = summarizeComposition([
      known(1),
      noData(2),
      known(3),
      noData(4),
    ]);

    expect(summary.ingredientCount).toBe(4);
    expect(summary.noDataCount).toBe(2);
  });

  it("lists each active class once, in label order", () => {
    // Out of order on purpose: label order comes from position.
    const rows = [
      known(5, "AHA"),
      known(1),
      known(4, "Retinoids"),
      known(2, "Niacinamide"),
      known(3, "AHA"),
    ];

    expect(summarizeComposition(rows).activeClasses).toEqual([
      "Niacinamide",
      "AHA",
      "Retinoids",
    ]);
  });

  it("returns no active classes for a product without actives", () => {
    expect(summarizeComposition([known(1), noData(2)]).activeClasses).toEqual(
      [],
    );
  });

  it("counts two label names of one ingredient as two ingredients", () => {
    // "Aqua" and "Water" matched to the same ingredient stay two rows.
    expect(summarizeComposition([known(1), known(2)]).ingredientCount).toBe(2);
  });

  it("summarizes an empty composition", () => {
    expect(summarizeComposition([])).toEqual({
      ingredientCount: 0,
      noDataCount: 0,
      activeClasses: [],
    });
  });
});
