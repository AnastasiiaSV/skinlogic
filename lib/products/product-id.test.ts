import { describe, expect, it } from "vitest";

import { parseProductId } from "./product-id";

const id = "3f2b8c1e-9a4d-4e7f-b6a2-1c5d8e9f0a7b";

describe("parseProductId", () => {
  it("returns a uuid as it is", () => {
    expect(parseProductId(id)).toBe(id);
  });

  it("accepts upper case, as Postgres does", () => {
    expect(parseProductId(id.toUpperCase())).toBe(id.toUpperCase());
  });

  it.each([
    { name: "a short string", value: "abc" },
    { name: "an empty string", value: "" },
    { name: "a uuid with surrounding spaces", value: ` ${id} ` },
    { name: "a uuid without dashes", value: id.replaceAll("-", "") },
    { name: "a uuid with a trailing segment", value: `${id}/x` },
    { name: "a number", value: 42 },
    { name: "an array, as for a repeated parameter", value: [id] },
    { name: "undefined", value: undefined },
  ])("returns null for $name", ({ value }) => {
    expect(parseProductId(value)).toBeNull();
  });
});
