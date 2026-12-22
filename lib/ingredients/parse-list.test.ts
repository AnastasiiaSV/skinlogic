import { describe, expect, it } from "vitest";

import { parseIngredientList } from "@/lib/ingredients/parse-list";

describe("parseIngredientList", () => {
  it.each([
    {
      description: "splits on commas",
      text: "Aqua, Glycerin, Retinol",
      expected: ["Aqua", "Glycerin", "Retinol"],
    },
    {
      description:
        "drops the header and the final period, splits on ; and bullets",
      text: "INGREDIENTS: Aqua; Glycerin \u2022 Retinol.",
      expected: ["Aqua", "Glycerin", "Retinol"],
    },
    {
      description: "splits on middle dots",
      text: "Aqua \u00B7 Glycerin",
      expected: ["Aqua", "Glycerin"],
    },
    {
      description: "keeps a comma inside a locant",
      text: "Aqua, 1,2-Hexanediol, Glycerin",
      expected: ["Aqua", "1,2-Hexanediol", "Glycerin"],
    },
    {
      description: "splits before a locant without a space",
      text: "Aqua,1,2-Hexanediol",
      expected: ["Aqua", "1,2-Hexanediol"],
    },
    {
      description: "keeps a locant in the middle of a name",
      text: "2-Bromo-2-Nitropropane-1,3-Diol, Aqua",
      expected: ["2-Bromo-2-Nitropropane-1,3-Diol", "Aqua"],
    },
    {
      description: "keeps a decimal comma before %",
      text: "Retinol 0,3%, Aqua",
      expected: ["Retinol 0,3%", "Aqua"],
    },
    {
      description: "keeps a decimal comma before a spaced %",
      text: "Retinol 0,3 %, Aqua",
      expected: ["Retinol 0,3 %", "Aqua"],
    },
    {
      description: "keeps a locant followed by an en dash",
      text: "Aqua, 1,2\u2013Hexanediol, Glycerin",
      expected: ["Aqua", "1,2\u2013Hexanediol", "Glycerin"],
    },
    {
      description: "keeps a locant followed by a minus sign",
      text: "Aqua, 1,2\u2212Hexanediol",
      expected: ["Aqua", "1,2\u2212Hexanediol"],
    },
    {
      description: "keeps consecutive locants with dashes",
      text: "1,2\u2013Hexanediol, 1,3\u2013Butylene Glycol",
      expected: ["1,2\u2013Hexanediol", "1,3\u2013Butylene Glycol"],
    },
    {
      description: "splits on fullwidth and ideographic commas",
      text: "Aqua\uFF0CGlycerin\u3001Retinol",
      expected: ["Aqua", "Glycerin", "Retinol"],
    },
    {
      description: "splits numbers followed by neither - nor %",
      text: "CI 77491,77492",
      expected: ["CI 77491", "77492"],
    },
    {
      description: "keeps separators inside parentheses",
      text: "Parfum (Limonene, Linalool), Aqua",
      expected: ["Parfum (Limonene, Linalool)", "Aqua"],
    },
    {
      description: "keeps separators inside square brackets",
      text: "Parfum [Limonene; Linalool], Aqua",
      expected: ["Parfum [Limonene; Linalool]", "Aqua"],
    },
    {
      description: "ignores unbalanced brackets",
      text: "Aqua (Water, Glycerin, Retinol",
      expected: ["Aqua (Water", "Glycerin", "Retinol"],
    },
    {
      description: "treats a line break as a space when separators exist",
      text: "Aqua, Sodium\n  Hyaluronate, Glycerin",
      expected: ["Aqua", "Sodium Hyaluronate", "Glycerin"],
    },
    {
      description: "splits on line breaks when there are no separators",
      text: "Ingredients:\nAqua\r\n1,3-Butylene Glycol\n\nRetinol",
      expected: ["Aqua", "1,3-Butylene Glycol", "Retinol"],
    },
    {
      description: "parses active and inactive sections in order",
      text: "Active ingredient: Salicylic Acid 2%. Inactive ingredients: Water, Glycerin.",
      expected: ["Salicylic Acid 2%", "Water", "Glycerin"],
    },
    {
      description: "accepts a space before the header colon",
      text: "Ingredients : Aqua, Glycerin",
      expected: ["Aqua", "Glycerin"],
    },
    {
      description:
        "drops repeats by normalized name and keeps the first spelling",
      text: "Aqua, Limonene, LIMONENE*, Water",
      expected: ["Aqua", "Limonene", "Water"],
    },
    {
      description: "keeps a period that does not end the section",
      text: "Alcohol Denat., Aqua",
      expected: ["Alcohol Denat.", "Aqua"],
    },
    {
      description: "drops the period that ends the section",
      text: "Aqua, Alcohol Denat.",
      expected: ["Aqua", "Alcohol Denat"],
    },
    {
      description: "never splits on /",
      text: "Aqua/Water, Caprylic/Capric Triglyceride",
      expected: ["Aqua/Water", "Caprylic/Capric Triglyceride"],
    },
    {
      description: "drops names that normalize to nothing",
      text: "Aqua,, *, Glycerin,",
      expected: ["Aqua", "Glycerin"],
    },
    { description: "returns nothing for empty text", text: "", expected: [] },
    {
      description: "returns nothing for whitespace",
      text: "  \n ",
      expected: [],
    },
  ])("$description", ({ text, expected }) => {
    expect(parseIngredientList(text)).toEqual(expected);
  });
});
