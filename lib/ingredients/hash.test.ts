import { describe, expect, it } from "vitest";

import { hashIngredients } from "@/lib/ingredients/hash";

describe("hashIngredients", () => {
  it("matches an independently computed SHA-256", () => {
    expect(hashIngredients(["Aqua", "Glycerin", "Retinol"])).toBe(
      "2e63be5c0a9e241c1581610bf7cad1220b43cd06b595971cc79576e53f9ecf75",
    );
  });

  it("ignores case, extra spaces and footnote marks", () => {
    expect(hashIngredients(["  AQUA", "Glycerin ", "Retinol*"])).toBe(
      hashIngredients(["Aqua", "Glycerin", "Retinol"]),
    );
  });

  it("changes when the order changes", () => {
    expect(hashIngredients(["Glycerin", "Aqua", "Retinol"])).not.toBe(
      hashIngredients(["Aqua", "Glycerin", "Retinol"]),
    );
  });

  it("returns the format the products CHECK requires", () => {
    expect(hashIngredients(["Aqua"])).toMatch(/^[0-9a-f]{64}$/);
  });
});
