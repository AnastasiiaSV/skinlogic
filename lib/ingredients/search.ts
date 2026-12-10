import { z } from "zod";

export const SEARCH_QUERY_MAX_LENGTH = 100;
export const SEARCH_RESULTS_LIMIT = 50;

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
 * Escapes the LIKE wildcards, so "%" or "_" in a query match only themselves.
 * Backslash is Postgres's default LIKE escape character, so it goes first.
 */
export function escapeLikePattern(text: string): string {
  return text.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/** One matching alias of an ingredient, as the search query returns it. */
export interface AliasMatch<Entry> {
  alias: string;
  entry: Entry;
}

/**
 * One entry per ingredient, best match first: an exact alias, then an alias
 * that starts with the query, then one that contains it. Ties go by name.
 * `query` must be normalized the same way as the aliases.
 */
export function rankSearchResults<Entry extends { slug: string; name: string }>(
  matches: readonly AliasMatch<Entry>[],
  query: string,
): Entry[] {
  const best = new Map<string, { rank: number; entry: Entry }>();

  for (const { alias, entry } of matches) {
    const rank = aliasRank(alias, query);
    if (rank === null) {
      continue;
    }
    const current = best.get(entry.slug);
    if (current === undefined || rank < current.rank) {
      best.set(entry.slug, { rank, entry });
    }
  }

  return [...best.values()]
    .toSorted(
      (a, b) =>
        a.rank - b.rank || a.entry.name.localeCompare(b.entry.name, "en"),
    )
    .slice(0, SEARCH_RESULTS_LIMIT)
    .map(({ entry }) => entry);
}

function aliasRank(alias: string, query: string): number | null {
  if (alias === query) {
    return 0;
  }
  if (alias.startsWith(query)) {
    return 1;
  }
  if (alias.includes(query)) {
    return 2;
  }
  // The database already filtered by LIKE; this guards against a caller that
  // passes rows matched by something looser.
  return null;
}
