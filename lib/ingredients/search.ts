import { z } from "zod";

import { normalizeIngredientName } from "./normalize";

export const SEARCH_QUERY_MAX_LENGTH = 100;
export const SEARCH_RESULTS_LIMIT = 50;
/**
 * Shorter queries are not searched: they match most aliases, and a trigram
 * index cannot serve them, since 1–2 characters make no trigram.
 */
export const SEARCH_MIN_QUERY_LENGTH = 3;

const searchQuerySchema = z.string().trim().max(SEARCH_QUERY_MAX_LENGTH);

/**
 * The ?q= value as a search query. Anything unusable (missing, repeated as
 * ?q=a&q=b, too long) becomes "", which shows the full list instead of an error.
 */
export function parseSearchQuery(raw: string | string[] | undefined): string {
  const result = searchQuerySchema.safeParse(raw);
  return result.success ? result.data : "";
}

/**
 * What the list shows for a query: every ingredient when there is no query or
 * it is too short to search, the search results otherwise. Counts the query as
 * it is searched: normalized, so surrounding spaces do not count.
 */
export type SearchMode = "browse" | "tooShort" | "search";

export function getSearchMode(query: string): SearchMode {
  const { length } = normalizeIngredientName(query);
  if (length === 0) {
    return "browse";
  }
  return length < SEARCH_MIN_QUERY_LENGTH ? "tooShort" : "search";
}

/**
 * Escapes the LIKE wildcards, so "%" or "_" in a query match only themselves.
 * Backslash is Postgres's default LIKE escape character, so it goes first.
 */
export function escapeLikePattern(text: string): string {
  return text.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/** One matching alias of an ingredient, as the search query returns it. */
export interface AliasMatch<Entry> {
  alias: string;
  /**
   * How similar the query is to the alias's words, 0 to 1
   * (strict_word_similarity). The database computes it only for similar
   * aliases; null for aliases that contain the query.
   */
  score: number | null;
  entry: Entry;
}

/** The alias does not contain the query; the database found it by similarity. */
const SIMILAR_RANK = 3;

interface RankedMatch<Entry> {
  rank: number;
  score: number | null;
  entry: Entry;
}

/**
 * One entry per ingredient, best match first: an exact alias, then an alias
 * that starts with the query, then one that contains it, then a similar one
 * (a likely typo), most similar first. Ties go by name.
 * `query` must be normalized the same way as the aliases.
 *
 * The database returns similar aliases only when no alias contains the query,
 * so in practice the matches are either ranks 0–2 or rank 3 alone. Mixed
 * input is still ranked as above: a defensive case, which keeps this function
 * correct whatever the SQL returns.
 */
export function rankSearchResults<Entry extends { slug: string; name: string }>(
  matches: readonly AliasMatch<Entry>[],
  query: string,
): Entry[] {
  const best = new Map<string, RankedMatch<Entry>>();

  for (const { alias, score, entry } of matches) {
    const match = { rank: aliasRank(alias, query), score, entry };
    const current = best.get(entry.slug);
    if (current === undefined || compareMatches(match, current) < 0) {
      best.set(entry.slug, match);
    }
  }

  return [...best.values()]
    .toSorted(
      (a, b) =>
        compareMatches(a, b) || a.entry.name.localeCompare(b.entry.name, "en"),
    )
    .slice(0, SEARCH_RESULTS_LIMIT)
    .map(({ entry }) => entry);
}

/**
 * Negative when `a` is the better match: a lower rank or, among similar
 * aliases, a higher score. Scores of the other ranks do not matter: the query
 * is in the alias, which says more than the similarity of the words.
 */
function compareMatches<Entry>(
  a: RankedMatch<Entry>,
  b: RankedMatch<Entry>,
): number {
  if (a.rank !== b.rank) {
    return a.rank - b.rank;
  }
  // A missing score counts as the least similar.
  return a.rank === SIMILAR_RANK ? (b.score ?? 0) - (a.score ?? 0) : 0;
}

function aliasRank(alias: string, query: string): number {
  if (alias === query) {
    return 0;
  }
  if (alias.startsWith(query)) {
    return 1;
  }
  if (alias.includes(query)) {
    return 2;
  }
  return SIMILAR_RANK;
}
