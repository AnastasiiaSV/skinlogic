import { describe, expect, it } from "vitest";

import { activeClasses } from "./data/active-classes";
import { ingredients } from "./data/ingredients";
import { collectAliases, parseSeed, type SeedIngredientInput } from "./schema";

const retinoid = { slug: "retinoid", name: "Retinoids" };

function ingredient(
  overrides: Partial<SeedIngredientInput> = {},
): SeedIngredientInput {
  return {
    slug: "glycerin",
    inciName: "Glycerin",
    description: "A humectant.",
    functions: ["humectant"],
    ...overrides,
  };
}

function parseIngredients(...rows: unknown[]) {
  return () => parseSeed({ activeClasses: [retinoid], ingredients: rows });
}

describe("parseSeed", () => {
  it("accepts the real seed data", () => {
    expect(() => parseSeed({ activeClasses, ingredients })).not.toThrow();
  });

  it("names both ingredients that claim the same alias", () => {
    const parse = parseIngredients(
      ingredient({ aliases: ["Glycerol"] }),
      ingredient({ slug: "other", inciName: "Other", aliases: [" GLYCEROL "] }),
    );

    expect(parse).toThrow(
      'alias "glycerol" is claimed by "glycerin" and "other"',
    );
  });

  it("rejects INCI names that differ only in case", () => {
    const parse = parseIngredients(
      ingredient(),
      ingredient({ slug: "other", inciName: "GLYCERIN" }),
    );

    expect(parse).toThrow(
      'alias "glycerin" is claimed by "glycerin" and "other"',
    );
  });

  it.each([{ aliases: ["Vitamin E"] }, { commonName: "Vitamin E" }])(
    "rejects an ambiguous name even if one ingredient claims it: %j",
    (overrides) => {
      expect(parseIngredients(ingredient(overrides))).toThrow(
        '"glycerin": "vitamin e" is ambiguous',
      );
    },
  );

  it("rejects an unknown function", () => {
    const parse = parseIngredients({
      ...ingredient(),
      functions: ["moisturizer"],
    });

    expect(parse).toThrow(/ingredients\[0\]\.functions\[0\]/);
  });

  it("rejects an unknown active class", () => {
    expect(parseIngredients(ingredient({ activeClass: "retinoids" }))).toThrow(
      '"glycerin": unknown active class "retinoids"',
    );
  });

  it.each([
    { activeClass: "retinoid", isFragrance: true },
    { activeClass: "retinoid", isPotentialIrritant: true },
    { isFragrance: true, isPotentialIrritant: true },
  ])("rejects an ingredient in two product-card groups: %j", (overrides) => {
    expect(parseIngredients(ingredient(overrides))).toThrow(
      '"glycerin": activeClass, isFragrance and isPotentialIrritant exclude each other',
    );
  });

  it.each([
    { activeClass: "retinoid" },
    { isFragrance: true },
    { isPotentialIrritant: true },
  ])("accepts an ingredient in one product-card group: %j", (overrides) => {
    expect(parseIngredients(ingredient(overrides))).not.toThrow();
  });

  it("rejects duplicate slugs", () => {
    const parse = parseIngredients(
      ingredient(),
      ingredient({ inciName: "Other" }),
    );

    expect(parse).toThrow('ingredient slug "glycerin" is used more than once');
  });

  it("rejects a misspelled field", () => {
    expect(parseIngredients({ ...ingredient(), isFragance: true })).toThrow(
      /isFragance/,
    );
  });
});

describe("collectAliases", () => {
  it("adds the INCI and common names and removes repeated aliases", () => {
    const aliases = collectAliases({
      inciName: "Aqua",
      commonName: "Water",
      aliases: ["AQUA", "water ", "Eau"],
    });

    expect(aliases).toEqual([
      { label: "Aqua", alias: "aqua" },
      { label: "Water", alias: "water" },
      { label: "Eau", alias: "eau" },
    ]);
  });

  it("works without a common name", () => {
    expect(
      collectAliases({ inciName: "Squalane", commonName: null, aliases: [] }),
    ).toEqual([{ label: "Squalane", alias: "squalane" }]);
  });

  it("keeps the original spelling in the label", () => {
    expect(
      collectAliases({
        inciName: "Copper Tripeptide-1",
        commonName: null,
        aliases: ["GHK-Cu", "Aqua/Water"],
      }),
    ).toEqual([
      { label: "Copper Tripeptide-1", alias: "copper tripeptide-1" },
      { label: "GHK-Cu", alias: "ghk-cu" },
      { label: "Aqua/Water", alias: "aqua/water" },
    ]);
  });

  it("keeps the first spelling when two names share an alias", () => {
    expect(
      collectAliases({
        inciName: "Niacinamide",
        commonName: "NIACINAMIDE",
        aliases: ["niacinamide"],
      }),
    ).toEqual([{ label: "Niacinamide", alias: "niacinamide" }]);
  });

  it("trims the label and collapses inner spaces in the alias", () => {
    expect(
      collectAliases({
        inciName: "Glycerin",
        commonName: null,
        aliases: [" Aqua  (Water) "],
      }),
    ).toContainEqual({ label: "Aqua  (Water)", alias: "aqua (water)" });
  });
});
