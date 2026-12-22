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
    ["Copper Tripeptide\u20131", "copper tripeptide-1"],
    ["GHK\u2212Cu", "ghk-cu"],
    ["Hyaluronic\u00A0Acid", "hyaluronic acid"],
    ["Gly\u00ADcerin", "glycerin"],
    ["\uFF32etinol", "retinol"],
    ["***", ""],
    ["Glycerin\u00B9", "glycerin"],
    ["Linalool\u00B2\u00B3", "linalool"],
    ["Glycolic Acid\uFF0A", "glycolic acid"],
    ["Copper Tripeptide-1", "copper tripeptide-1"],
  ])("turns %j into %j", (name, expected) => {
    expect(normalizeIngredientName(name)).toBe(expected);
  });

  it.each([
    " Copper Tripeptide\u20131™ ",
    "Glycolic Acid\uFF0A",
    "Glycerin\u00B9",
  ])("leaves the normalized form of %j unchanged", (name) => {
    const once = normalizeIngredientName(name);

    expect(normalizeIngredientName(once)).toBe(once);
  });
});
