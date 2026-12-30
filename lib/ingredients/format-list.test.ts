import { describe, expect, it } from "vitest";

import { formatIngredientList } from "./format-list";
import { parseIngredientList } from "./parse-list";

describe("formatIngredientList", () => {
  it("joins names with a comma and a space", () => {
    expect(formatIngredientList(["Aqua", "Glycerin"])).toBe("Aqua, Glycerin");
  });

  it("gives back the same names when parsed again", () => {
    const labels = [
      "Aqua",
      "1,2-Hexanediol",
      "Parfum (Limonene, Linalool)",
      "Retinol 0,3%",
    ];

    expect(parseIngredientList(formatIngredientList(labels))).toEqual(labels);
  });

  // Known limitation: a name the parser splits, kept whole by matchName after
  // an edit in review, is split again on the way back to the text field.
  it("does not keep a locant with a fullwidth hyphen in one piece", () => {
    expect(
      parseIngredientList(
        formatIngredientList(["Aqua", "1,2\uFF0DHexanediol"]),
      ),
    ).toEqual(["Aqua", "1", "2\uFF0DHexanediol"]);
  });
});
