import { describe, expect, it } from "vitest";

import { MAX_LIST_LENGTH, MAX_NAME_LENGTH, MAX_NAMES } from "./limits";
import { parseListInput, parseNameInput } from "./list-input";

/** `count` different names: the parser drops repeats, so "a, a" is one name. */
function distinctNames(count: number): string {
  return Array.from({ length: count }, (_, index) => `Name ${index}`).join(
    ", ",
  );
}

/**
 * A list of exactly `length` characters made of 40 long names, so it hits the
 * text limit without breaking the name or count limits.
 */
function listOfLength(length: number): string {
  const text = Array.from({ length: 40 }, (_, index) =>
    `Name ${index} `.padEnd(248, "x"),
  ).join(", ");
  return text + "y".repeat(length - text.length);
}

describe("parseListInput", () => {
  it.each([
    { description: "a number", value: 42 },
    { description: "null", value: null },
    { description: "undefined", value: undefined },
    { description: "an object", value: { text: "Aqua" } },
    { description: "an array", value: ["Aqua"] },
    { description: "an empty string", value: "" },
    { description: "only whitespace", value: " \n\t " },
    { description: "only separators", value: " ,, . " },
    { description: "only a null character", value: "\u0000" },
  ])("rejects $description as listEmpty", ({ value }) => {
    expect(parseListInput(value)).toEqual({ ok: false, error: "listEmpty" });
  });

  it.each([
    {
      description: "text at the length limit",
      value: listOfLength(MAX_LIST_LENGTH),
      expected: true,
    },
    {
      description: "text over the length limit",
      value: listOfLength(MAX_LIST_LENGTH + 1),
      expected: "listTooLong",
    },
    {
      description: "text over the limit even if it holds no names",
      value: ",".repeat(MAX_LIST_LENGTH + 1),
      expected: "listTooLong",
    },
    {
      description: "the most names allowed",
      value: distinctNames(MAX_NAMES),
      expected: true,
    },
    {
      description: "one name too many",
      value: distinctNames(MAX_NAMES + 1),
      expected: "tooManyNames",
    },
    {
      description: "a name at the length limit",
      value: `Aqua, ${"x".repeat(MAX_NAME_LENGTH)}`,
      expected: true,
    },
    {
      description: "a name over the length limit",
      value: `Aqua, ${"x".repeat(MAX_NAME_LENGTH + 1)}`,
      expected: "nameTooLong",
    },
  ])("$description", ({ value, expected }) => {
    const result = parseListInput(value);
    if (expected === true) {
      expect(result.ok).toBe(true);
    } else {
      expect(result).toEqual({ ok: false, error: expected });
    }
  });

  it("checks that the limit helper builds what it says", () => {
    expect(listOfLength(MAX_LIST_LENGTH)).toHaveLength(MAX_LIST_LENGTH);
  });

  it.each([
    {
      description: "keeps label order and spelling",
      value: "AQUA, glycerin, Retinol 0,3%",
      expected: ["AQUA", "glycerin", "Retinol 0,3%"],
    },
    {
      description: "removes a null character inside a name",
      value: "Aqua, Gly\u0000cerin",
      expected: ["Aqua", "Glycerin"],
    },
    {
      description: "trims the text",
      value: "\n  Aqua, Glycerin  \n",
      expected: ["Aqua", "Glycerin"],
    },
  ])("$description", ({ value, expected }) => {
    expect(parseListInput(value)).toEqual({ ok: true, labels: expected });
  });
});

describe("parseNameInput", () => {
  it.each([
    { description: "a number", value: 42 },
    { description: "null", value: null },
    { description: "an object", value: { name: "Aqua" } },
    { description: "an empty string", value: "" },
    { description: "only whitespace", value: " \n " },
    { description: "a name that normalizes to nothing", value: "*" },
    { description: "only a null character", value: "\u0000" },
  ])("rejects $description as nameEmpty", ({ value }) => {
    expect(parseNameInput(value)).toEqual({ ok: false, error: "nameEmpty" });
  });

  it.each([
    {
      description: "a name over the length limit",
      value: "x".repeat(MAX_NAME_LENGTH + 1),
    },
    {
      description: "a name over the limit after whitespace is collapsed",
      value: `${"x".repeat(MAX_NAME_LENGTH)} y`,
    },
  ])("rejects $description as nameTooLong", ({ value }) => {
    expect(parseNameInput(value)).toEqual({
      ok: false,
      error: "nameTooLong",
    });
  });

  it.each([
    {
      description: "keeps the user's spelling",
      value: "  AQUA  ",
      expected: "AQUA",
    },
    {
      description: "keeps a name with commas as one name",
      value: "1,2\uFF0DHexanediol",
      expected: "1,2\uFF0DHexanediol",
    },
    {
      description: "keeps a bracket group with commas",
      value: "Parfum (Limonene, Linalool)",
      expected: "Parfum (Limonene, Linalool)",
    },
    {
      description: "turns a line break inside a name into a space",
      value: "Caprylic/Capric\r\nTriglyceride",
      expected: "Caprylic/Capric Triglyceride",
    },
    {
      description: "removes a null character",
      value: "Gly\u0000cerin",
      expected: "Glycerin",
    },
    {
      description: "accepts a name at the limit once whitespace is collapsed",
      value: `${"x".repeat(MAX_NAME_LENGTH / 2 - 1)}   ${"x".repeat(MAX_NAME_LENGTH / 2)}`,
      expected: `${"x".repeat(MAX_NAME_LENGTH / 2 - 1)} ${"x".repeat(MAX_NAME_LENGTH / 2)}`,
    },
  ])("$description", ({ value, expected }) => {
    expect(parseNameInput(value)).toEqual({ ok: true, label: expected });
  });
});
