import { describe, expect, it } from "vitest";

import { isValidSlug } from "./slug";

describe("isValidSlug", () => {
  it.each(["retinol", "ascorbic-acid", "peg-40"])("accepts %s", (slug) => {
    expect(isValidSlug(slug)).toBe(true);
  });

  it.each(["RETINOL!!", "Retinol", "-retinol", "retinol-", "a--b", "", "a b"])(
    "rejects %j",
    (slug) => {
      expect(isValidSlug(slug)).toBe(false);
    },
  );
});
