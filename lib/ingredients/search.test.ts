import { describe, expect, it } from "vitest";

import {
  escapeLikePattern,
  parseSearchQuery,
  rankSearchResults,
  SEARCH_QUERY_MAX_LENGTH,
  SEARCH_RESULTS_LIMIT,
} from "./search";

describe("parseSearchQuery", () => {
  it("trims the query", () => {
    expect(parseSearchQuery("  retinol ")).toBe("retinol");
  });

  it("treats a missing parameter as no query", () => {
    expect(parseSearchQuery(undefined)).toBe("");
  });

  it("treats a repeated parameter as no query", () => {
    expect(parseSearchQuery(["retinol", "niacinamide"])).toBe("");
  });

  it("accepts a query of the maximum length", () => {
    const query = "a".repeat(SEARCH_QUERY_MAX_LENGTH);
    expect(parseSearchQuery(query)).toBe(query);
  });

  it("checks the length after trimming", () => {
    const query = "a".repeat(SEARCH_QUERY_MAX_LENGTH);
    expect(parseSearchQuery(`  ${query}  `)).toBe(query);
  });

  it("treats a too long query as no query", () => {
    expect(parseSearchQuery("a".repeat(SEARCH_QUERY_MAX_LENGTH + 1))).toBe("");
  });
});

describe("escapeLikePattern", () => {
  it("escapes % so it does not match everything", () => {
    expect(escapeLikePattern("%")).toBe("\\%");
    expect(escapeLikePattern("100%")).toBe("100\\%");
  });

  it("escapes _ so it does not match any one character", () => {
    expect(escapeLikePattern("peg_40")).toBe("peg\\_40");
  });

  it("escapes the escape character itself", () => {
    expect(escapeLikePattern("a\\b")).toBe("a\\\\b");
  });

  it("leaves other text alone", () => {
    expect(escapeLikePattern("aqua/water (eau)")).toBe("aqua/water (eau)");
  });
});

describe("rankSearchResults", () => {
  function entry(slug: string, name = slug) {
    return { slug, name };
  }

  function slugsOf(entries: { slug: string }[]) {
    return entries.map(({ slug }) => slug);
  }

  it("ranks an exact alias, then a prefix, then a substring", () => {
    const results = rankSearchResults(
      [
        { alias: "sodium retinoate", entry: entry("a-contains") },
        { alias: "hydroxypinacolone retinoate", entry: entry("b-contains") },
        { alias: "retinal", entry: entry("c-prefix") },
        { alias: "retin", entry: entry("d-exact") },
      ],
      "retin",
    );

    expect(slugsOf(results)).toEqual([
      "d-exact",
      "c-prefix",
      "a-contains",
      "b-contains",
    ]);
  });

  it("returns one result per ingredient with its best rank", () => {
    const results = rankSearchResults(
      [
        {
          alias: "l-ascorbic acid",
          entry: entry("ascorbic-acid", "Vitamin C"),
        },
        { alias: "ascorbyl glucoside", entry: entry("ascorbyl-glucoside") },
        { alias: "ascorbic acid", entry: entry("ascorbic-acid", "Vitamin C") },
      ],
      "ascorbic acid",
    );

    expect(slugsOf(results)).toEqual(["ascorbic-acid"]);
  });

  it("lets a better alias of an ingredient move it ahead of others", () => {
    const results = rankSearchResults(
      [
        { alias: "panthenol", entry: entry("b-panthenol", "Panthenol") },
        {
          alias: "d-panthenol",
          entry: entry("a-dexpanthenol", "Dexpanthenol"),
        },
        {
          alias: "dexpanthenol",
          entry: entry("a-dexpanthenol", "Dexpanthenol"),
        },
      ],
      "panthenol",
    );

    expect(slugsOf(results)).toEqual(["b-panthenol", "a-dexpanthenol"]);
  });

  it("sorts equal ranks by name", () => {
    const results = rankSearchResults(
      [
        { alias: "zinc oxide", entry: entry("zinc", "Zinc Oxide") },
        {
          alias: "titanium dioxide",
          entry: entry("titanium", "Titanium Dioxide"),
        },
        { alias: "iron oxides", entry: entry("iron", "Iron Oxides") },
      ],
      "oxide",
    );

    expect(slugsOf(results)).toEqual(["iron", "titanium", "zinc"]);
  });

  it("drops aliases that do not contain the query", () => {
    expect(
      rankSearchResults(
        [{ alias: "glycerin", entry: entry("glycerin") }],
        "urea",
      ),
    ).toEqual([]);
  });

  it(`returns at most ${SEARCH_RESULTS_LIMIT} results`, () => {
    const matches = Array.from(
      { length: SEARCH_RESULTS_LIMIT + 10 },
      (_, i) => ({
        alias: `acid ${i}`,
        entry: entry(`acid-${String(i).padStart(3, "0")}`),
      }),
    );

    const results = rankSearchResults(matches, "acid");

    expect(results).toHaveLength(SEARCH_RESULTS_LIMIT);
    expect(results[0]?.slug).toBe("acid-000");
  });

  it("keeps the best-ranked results when it cuts the list", () => {
    const matches = [
      ...Array.from({ length: SEARCH_RESULTS_LIMIT }, (_, i) => ({
        alias: `x acid ${i}`,
        entry: entry(`contains-${i}`, `A ${String(i).padStart(3, "0")}`),
      })),
      { alias: "acid", entry: entry("exact", "Z exact") },
    ];

    const results = rankSearchResults(matches, "acid");

    expect(results[0]?.slug).toBe("exact");
    expect(results).toHaveLength(SEARCH_RESULTS_LIMIT);
  });
});
