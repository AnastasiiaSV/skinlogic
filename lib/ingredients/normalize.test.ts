import { describe, expect, it } from "vitest";

import { normalizeIngredientName } from "@/lib/ingredients/normalize";

describe("normalizeIngredientName", () => {
  it.each([
    ["Retinol", "retinol"],
    ["  Glycolic Acid ", "glycolic acid"],
    ["Sodium\n  Hyaluronate", "sodium hyaluronate"],
    ["Caprylic/Capric Triglyceride", "caprylic/capric triglyceride"],
    ["Alcohol Denat.", "alcohol denat."],
    ["Glycolic Acid*", "glycolic acid"],
    ["Limonene†", "limonene"],
    ["Retinol™", "retinol"],
    ["Copper Tripeptide–1", "copper tripeptide-1"],
    ["GHK−Cu", "ghk-cu"],
    ["Hyaluronic Acid", "hyaluronic acid"],
    ["Gly­cerin", "glycerin"],
    ["Ｒetinol", "retinol"],
    ["***", ""],
  ])("turns %j into %j", (name, expected) => {
    expect(normalizeIngredientName(name)).toBe(expected);
  });

  it("leaves an already normalized name unchanged", () => {
    const once = normalizeIngredientName(" Copper Tripeptide–1™ ");

    expect(normalizeIngredientName(once)).toBe(once);
  });
});
