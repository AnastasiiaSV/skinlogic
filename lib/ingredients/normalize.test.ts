import { describe, expect, it } from "vitest";

import { normalizeIngredientName } from "@/lib/ingredients/normalize";

describe("normalizeIngredientName", () => {
  it.each([
    ["Retinol", "retinol"],
    ["  Glycolic Acid ", "glycolic acid"],
    ["Sodium\n  Hyaluronate", "sodium hyaluronate"],
    ["Caprylic/Capric Triglyceride", "caprylic/capric triglyceride"],
    ["Alcohol Denat.", "alcohol denat."],
  ])("turns %j into %j", (name, expected) => {
    expect(normalizeIngredientName(name)).toBe(expected);
  });
});
