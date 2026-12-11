import { describe, expect, it } from "vitest";

import { ogTitleFontSize } from "@/lib/og/title-font-size";

describe("ogTitleFontSize", () => {
  it.each([
    ["Retinol", 80],
    ["a".repeat(20), 80],
    ["a".repeat(21), 64],
    ["a".repeat(32), 64],
    ["a".repeat(33), 56],
    ["Caprylic/Capric Triglyceride", 64],
  ])("sizes %j at %ipx", (name, expected) => {
    expect(ogTitleFontSize(name)).toBe(expected);
  });

  it("never grows as the name gets longer", () => {
    const sizes = Array.from({ length: 60 }, (_, length) =>
      ogTitleFontSize("a".repeat(length + 1)),
    );

    expect(sizes).toEqual(sizes.toSorted((a, b) => b - a));
  });
});
