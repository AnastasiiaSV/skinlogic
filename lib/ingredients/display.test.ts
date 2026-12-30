import { describe, expect, it } from "vitest";

import {
  displayName,
  ingredientGroup,
  isNamedOnLabel,
  labelsSeenOnPackaging,
} from "./display";

function aliases(...labels: string[]) {
  return labels.map((label) => ({ label, alias: label.toLowerCase() }));
}

describe("displayName", () => {
  it("prefers the common name", () => {
    expect(displayName({ inciName: "Aqua", commonName: "Water" })).toBe(
      "Water",
    );
  });

  it("falls back to the INCI name", () => {
    expect(displayName({ inciName: "Squalane", commonName: null })).toBe(
      "Squalane",
    );
  });
});

describe("isNamedOnLabel", () => {
  const water = { inciName: "Aqua", commonName: "Water" };
  const squalane = { inciName: "Squalane", commonName: null };
  const retinol = { inciName: "Retinol", commonName: null };

  it.each([
    { label: "AQUA", names: water, expected: true },
    { label: "Water", names: water, expected: true },
    { label: "  aqua ", names: water, expected: true },
    { label: "Eau", names: water, expected: false },
    { label: "Squalane (Retinol)", names: squalane, expected: false },
    { label: "Retinol 0,3%", names: retinol, expected: false },
  ])("$label → $expected", ({ label, names, expected }) => {
    expect(isNamedOnLabel(label, names)).toBe(expected);
  });
});

describe("labelsSeenOnPackaging", () => {
  it("drops the INCI and common names and keeps the order", () => {
    expect(
      labelsSeenOnPackaging(aliases("Aqua", "Water", "Eau", "Aqua/Water"), {
        inciName: "Aqua",
        commonName: "Water",
      }),
    ).toEqual(["Eau", "Aqua/Water"]);
  });

  it("matches the INCI name in another case", () => {
    expect(
      labelsSeenOnPackaging(aliases("Niacinamide", "Vitamin B3"), {
        inciName: "NIACINAMIDE",
        commonName: null,
      }),
    ).toEqual(["Vitamin B3"]);
  });

  it("works without a common name", () => {
    expect(
      labelsSeenOnPackaging(aliases("Tocopherol", "Vitamin E Oil"), {
        inciName: "Tocopherol",
        commonName: null,
      }),
    ).toEqual(["Vitamin E Oil"]);
  });

  it("returns nothing when every alias is already shown", () => {
    expect(
      labelsSeenOnPackaging(aliases("Glycerin"), {
        inciName: "Glycerin",
        commonName: null,
      }),
    ).toEqual([]);
  });
});

describe("ingredientGroup", () => {
  const plain = {
    activeClass: null,
    isFragrance: false,
    isPotentialIrritant: false,
  };

  it("returns the active class by name", () => {
    expect(
      ingredientGroup({ ...plain, activeClass: { name: "Retinoids" } }),
    ).toEqual({ kind: "activeClass", name: "Retinoids" });
  });

  it("prefers the active class over both flags", () => {
    expect(
      ingredientGroup({
        activeClass: { name: "AHA" },
        isFragrance: true,
        isPotentialIrritant: true,
      }),
    ).toEqual({ kind: "activeClass", name: "AHA" });
  });

  it("prefers fragrance over potential irritant", () => {
    expect(
      ingredientGroup({
        ...plain,
        isFragrance: true,
        isPotentialIrritant: true,
      }),
    ).toEqual({ kind: "fragrance" });
  });

  it("falls back to potential irritant", () => {
    expect(ingredientGroup({ ...plain, isPotentialIrritant: true })).toEqual({
      kind: "potentialIrritant",
    });
  });

  it("returns null when nothing applies", () => {
    expect(ingredientGroup(plain)).toBeNull();
  });
});
