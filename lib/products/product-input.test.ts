import { describe, expect, it } from "vitest";

import { MAX_NAME_LENGTH, MAX_NAMES } from "@/lib/ingredients/limits";

import { MAX_BRAND_LENGTH, MAX_PRODUCT_NAME_LENGTH } from "./limits";
import { parseProductInput } from "./product-input";

const valid = {
  name: "Night Serum",
  brand: "Acme",
  labels: ["Aqua", "Retinol"],
};

const names = (count: number) =>
  Array.from({ length: count }, (_, index) => `Ingredient ${index + 1}`);

describe("parseProductInput", () => {
  it("returns the product with its fields tidied up", () => {
    expect(
      parseProductInput({
        name: "  Night\u0000   Serum ",
        brand: " The\tAcme  Co ",
        labels: [" Aqua ", "Retinol\n0,3%"],
      }),
    ).toEqual({
      ok: true,
      product: {
        name: "Night Serum",
        brand: "The Acme Co",
        labels: ["Aqua", "Retinol 0,3%"],
      },
    });
  });

  it("keeps the label order", () => {
    const labels = ["Glycerin", "Aqua", "Retinol"];
    const result = parseProductInput({ ...valid, labels });
    expect(result.ok && result.product.labels).toEqual(labels);
  });

  it("ignores fields it doesn't read, such as a user id or a hash", () => {
    expect(
      parseProductInput({
        ...valid,
        userId: "someone-else",
        ingredientsHash: "a".repeat(64),
        ingredientIds: [1, 2],
      }),
    ).toEqual({ ok: true, product: valid });
  });

  describe("brand", () => {
    it.each([
      { case: "empty", brand: "" },
      { case: "spaces only", brand: "   " },
      { case: "missing", brand: undefined },
      { case: "null", brand: null },
      { case: "not a string", brand: 42 },
    ])("is null when $case", ({ brand }) => {
      const result = parseProductInput({ ...valid, brand });
      expect(result).toEqual({ ok: true, product: { ...valid, brand: null } });
    });

    it("accepts the longest brand and rejects one character more", () => {
      const longest = "b".repeat(MAX_BRAND_LENGTH);
      expect(parseProductInput({ ...valid, brand: longest }).ok).toBe(true);
      expect(parseProductInput({ ...valid, brand: `${longest}b` })).toEqual({
        ok: false,
        error: "brandTooLong",
      });
    });

    it("measures the brand after tidying it up", () => {
      const brand = ` ${"b".repeat(MAX_BRAND_LENGTH)} `;
      expect(parseProductInput({ ...valid, brand }).ok).toBe(true);
    });
  });

  describe("name", () => {
    it.each([
      { case: "empty", name: "" },
      { case: "spaces only", name: "   " },
      { case: "punctuation only", name: "— * ." },
      { case: "a zero-width space only", name: "\u200B" },
      { case: "U+0000 only", name: "\u0000" },
      { case: "not a string", name: 42 },
      { case: "missing", name: undefined },
    ])("is productNameEmpty when $case", ({ name }) => {
      expect(parseProductInput({ ...valid, name })).toEqual({
        ok: false,
        error: "productNameEmpty",
      });
    });

    it.each(["Сироватка", "5%", "B5"])("accepts %j", (name) => {
      expect(parseProductInput({ ...valid, name }).ok).toBe(true);
    });

    it("accepts the longest name and rejects one character more", () => {
      const longest = "n".repeat(MAX_PRODUCT_NAME_LENGTH);
      expect(parseProductInput({ ...valid, name: longest }).ok).toBe(true);
      expect(parseProductInput({ ...valid, name: `${longest}n` })).toEqual({
        ok: false,
        error: "productNameTooLong",
      });
    });
  });

  describe("labels", () => {
    it("is listEmpty for an empty array", () => {
      expect(parseProductInput({ ...valid, labels: [] })).toEqual({
        ok: false,
        error: "listEmpty",
      });
    });

    it("accepts the most names allowed", () => {
      const result = parseProductInput({ ...valid, labels: names(MAX_NAMES) });
      expect(result.ok).toBe(true);
    });

    it.each([
      { case: `${MAX_NAMES + 1} names`, labels: names(MAX_NAMES + 1) },
      // Checked before the elements: an empty name would also be invalid.
      { case: "too many names, one empty", labels: [...names(MAX_NAMES), ""] },
      { case: "not an array", labels: "Aqua, Retinol" },
      { case: "missing", labels: undefined },
      { case: "a name that is not a string", labels: ["Aqua", 42] },
      { case: "an empty name", labels: ["Aqua", "  "] },
      { case: "a name of marks only", labels: ["Aqua", "*"] },
      { case: "a name too long", labels: ["n".repeat(MAX_NAME_LENGTH + 1)] },
      { case: "an exact repeat", labels: ["Retinol", "Aqua", "Retinol"] },
      { case: "a repeat after normalization", labels: ["Retinol", "retinol*"] },
    ])("is listInvalid for $case", ({ labels }) => {
      expect(parseProductInput({ ...valid, labels })).toEqual({
        ok: false,
        error: "listInvalid",
      });
    });

    it("allows different names of one ingredient", () => {
      const labels = ["Aqua", "Water"];
      expect(parseProductInput({ ...valid, labels }).ok).toBe(true);
    });
  });

  it.each([null, undefined, "Night Serum", 42, ["Night Serum"]])(
    "is productNameEmpty for %j, which is not an object",
    (value) => {
      expect(parseProductInput(value)).toEqual({
        ok: false,
        error: "productNameEmpty",
      });
    },
  );

  it("reports the errors in order: name, brand, list", () => {
    const tooLongName = "n".repeat(MAX_PRODUCT_NAME_LENGTH + 1);
    const tooLongBrand = "b".repeat(MAX_BRAND_LENGTH + 1);
    const cases = [
      [{ name: "", brand: tooLongBrand, labels: [] }, "productNameEmpty"],
      [
        { name: tooLongName, brand: tooLongBrand, labels: [] },
        "productNameTooLong",
      ],
      [{ name: "Serum", brand: tooLongBrand, labels: [] }, "brandTooLong"],
      [{ name: "Serum", brand: "", labels: [] }, "listEmpty"],
    ] as const;

    for (const [value, error] of cases) {
      expect(parseProductInput(value)).toEqual({ ok: false, error });
    }
  });
});
