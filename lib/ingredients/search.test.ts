import { describe, expect, it } from "vitest";

import {
  escapeLikePattern,
  getSearchMode,
  parseSearchQuery,
  rankSearchResults,
  SEARCH_MIN_QUERY_LENGTH,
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

describe("getSearchMode", () => {
  it("browses the full list without a query", () => {
    expect(getSearchMode("")).toBe("browse");
    expect(getSearchMode("   ")).toBe("browse");
  });

  it.each(["a", "ac"])("treats %j as too short", (query) => {
    expect(getSearchMode(query)).toBe("tooShort");
  });

  it(`searches from ${SEARCH_MIN_QUERY_LENGTH} characters`, () => {
    expect(getSearchMode("eau")).toBe("search");
  });

  it("counts the normalized query, without surrounding spaces", () => {
    expect(getSearchMode("  ac  ")).toBe("tooShort");
    expect(getSearchMode(" eau ")).toBe("search");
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
        { alias: "sodium retinoate", score: null, entry: entry("a-contains") },
        {
          alias: "hydroxypinacolone retinoate",
          score: null,
          entry: entry("b-contains"),
        },
        { alias: "retinal", score: null, entry: entry("c-prefix") },
        { alias: "retin", score: null, entry: entry("d-exact") },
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
          score: null,
          entry: entry("ascorbic-acid", "Vitamin C"),
        },
        {
          alias: "ascorbyl glucoside",
          score: null,
          entry: entry("ascorbyl-glucoside"),
        },
        {
          alias: "ascorbic acid",
          score: null,
          entry: entry("ascorbic-acid", "Vitamin C"),
        },
      ],
      "ascorbic acid",
    );

    // ascorbyl glucoside does not contain the query: a similar match, last.
    expect(slugsOf(results)).toEqual(["ascorbic-acid", "ascorbyl-glucoside"]);
  });

  it("lets a better alias of an ingredient move it ahead of others", () => {
    const results = rankSearchResults(
      [
        {
          alias: "panthenol",
          score: null,
          entry: entry("b-panthenol", "Panthenol"),
        },
        {
          alias: "d-panthenol",
          score: null,
          entry: entry("a-dexpanthenol", "Dexpanthenol"),
        },
        {
          alias: "dexpanthenol",
          score: null,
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
        {
          alias: "zinc oxide",
          score: null,
          entry: entry("zinc", "Zinc Oxide"),
        },
        {
          alias: "titanium dioxide",
          score: null,
          entry: entry("titanium", "Titanium Dioxide"),
        },
        {
          alias: "iron oxides",
          score: null,
          entry: entry("iron", "Iron Oxides"),
        },
      ],
      "oxide",
    );

    expect(slugsOf(results)).toEqual(["iron", "titanium", "zinc"]);
  });

  it("ranks a similar alias after a substring", () => {
    const results = rankSearchResults(
      [
        { alias: "salicylic acid", score: 0.5, entry: entry("a-similar") },
        { alias: "x salicilic", score: 1, entry: entry("b-contains") },
      ],
      "salicilic",
    );

    expect(slugsOf(results)).toEqual(["b-contains", "a-similar"]);
  });

  it("gives an ingredient its most similar alias", () => {
    const results = rankSearchResults(
      [
        { alias: "panthenol", score: 0.6, entry: entry("a-panthenol") },
        { alias: "dexpanthenol", score: 0.7, entry: entry("b-dexpanthenol") },
        { alias: "d-panthenol", score: 0.8, entry: entry("a-panthenol") },
      ],
      "panthenl",
    );

    expect(slugsOf(results)).toEqual(["a-panthenol", "b-dexpanthenol"]);
  });

  it("sorts similar aliases with an equal score by name", () => {
    const results = rankSearchResults(
      [
        { alias: "zinc oxyde", score: 0.6, entry: entry("zinc", "Zinc Oxide") },
        { alias: "iron oxyde", score: 0.6, entry: entry("iron", "Iron Oxide") },
      ],
      "oxide",
    );

    expect(slugsOf(results)).toEqual(["iron", "zinc"]);
  });

  it("lets an exact alias beat a more similar alias of the same ingredient", () => {
    const results = rankSearchResults(
      [
        { alias: "hyaluronan", score: 0.9, entry: entry("b-hyaluronic") },
        { alias: "hyaluronic", score: 0.3, entry: entry("b-hyaluronic") },
        { alias: "hyaluronate", score: 0.8, entry: entry("a-hyaluronate") },
      ],
      "hyaluronic",
    );

    expect(slugsOf(results)).toEqual(["b-hyaluronic", "a-hyaluronate"]);
  });

  it(`returns at most ${SEARCH_RESULTS_LIMIT} results`, () => {
    const matches = Array.from(
      { length: SEARCH_RESULTS_LIMIT + 10 },
      (_, i) => ({
        alias: `acid ${i}`,
        score: null,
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
        score: null,
        entry: entry(`contains-${i}`, `A ${String(i).padStart(3, "0")}`),
      })),
      { alias: "acid", score: null, entry: entry("exact", "Z exact") },
    ];

    const results = rankSearchResults(matches, "acid");

    expect(results[0]?.slug).toBe("exact");
    expect(results).toHaveLength(SEARCH_RESULTS_LIMIT);
  });
});
