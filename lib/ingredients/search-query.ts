import "server-only";

import { sql, type SQL } from "drizzle-orm";
import { z } from "zod";

import { activeClasses, ingredientAliases, ingredients } from "@/lib/db/schema";

import { escapeLikePattern, SEARCH_MIN_QUERY_LENGTH } from "./search";

/**
 * The SQL of the encyclopedia search: every alias that contains the query,
 * with its ingredient; only when there is none, the aliases similar to the
 * query (a likely typo), with a similarity score. Returned unexecuted, so
 * searchIngredients runs it and scripts/explain-search.ts measures the very
 * same statement.
 *
 * Lives outside queries.ts because that module imports next/cache, which the
 * script cannot load outside Next.js.
 *
 * `normalizedQuery` must be normalized with normalizeIngredientName and not
 * empty.
 */
export function buildIngredientSearchQuery(normalizedQuery: string): SQL {
  // DB: raw SQL, because Drizzle's query builder has no trigram operators.
  // The `sql` tag still sends every value as a bound parameter, and the
  // schema objects render as quoted names, so a renamed column is a type error.
  const columns = sql`
    ${ingredientAliases.alias} as "alias",
    ${ingredients.slug} as "slug",
    ${ingredients.inciName} as "inciName",
    ${ingredients.commonName} as "commonName",
    ${ingredients.isFragrance} as "isFragrance",
    ${ingredients.isPotentialIrritant} as "isPotentialIrritant",
    ${activeClasses.name} as "activeClassName"
  `;
  const aliasesWithIngredients = sql`
    from ${ingredientAliases}
    inner join ${ingredients}
      on ${ingredientAliases.ingredientId} = ${ingredients.id}
    left join ${activeClasses}
      on ${ingredients.activeClassId} = ${activeClasses.id}
  `;

  // DB: aliases are stored normalized (lowercase, CHECK on the table), and the
  // query is normalized the same way, so a case-sensitive LIKE finds every
  // match. Escaping keeps "%" and "_" in the query literal.
  // No score here: ranking needs it only for similar aliases, and computing it
  // for thousands of substring matches is what made broad queries slow.
  // null rather than a constant such as 0, which would read as "not similar".
  const substringMatches = sql`
    select ${columns}, null::real as "score"
    ${aliasesWithIngredients}
    where ${ingredientAliases.alias} like ${`%${escapeLikePattern(normalizedQuery)}%`}
  `;

  // Shorter queries make no trigram, so there is no similarity to look for.
  // The app never sends them; the measuring script does, for comparison.
  if (normalizedQuery.length < SEARCH_MIN_QUERY_LENGTH) {
    return substringMatches;
  }

  // DB: similarity is a fallback, computed only when no alias contains the
  // query. It is the expensive part: on its own it returns every alias that
  // shares a whole word with the query ("sodium hya" → every "sodium …"), and
  // each one is rechecked and scored. A typo is what makes LIKE miss, so that
  // is when it runs.
  //
  // DB: the CTE is referenced twice, so Postgres materializes it: the LIKE
  // part runs once, and both references read its result.
  //
  // DB: `not exists (…)` does not depend on the outer row, so Postgres runs it
  // once as an InitPlan and puts a One-Time Filter on the similarity branch.
  // When LIKE found something, the filter is false and EXPLAIN ANALYZE shows
  // that branch as "never executed": no index scan, no scoring.
  //
  // DB: `query <<% alias` is true when strict_word_similarity(query, alias)
  // reaches pg_trgm.strict_word_similarity_threshold (default 0.5).
  // - Strict compares the query with whole words of the alias, not with any
  //   stretch of it, so "glycer" does not pull in "butylene glycol".
  // - Postgres uses an index only for an operator of the index's operator
  //   class: gin_trgm_ops supports <<% (and LIKE), but
  //   `strict_word_similarity(…) >= 0.5` in WHERE is a plain function call,
  //   evaluated on every row.
  return sql`
    with substring_matches as (${substringMatches})
    select * from substring_matches
    union all
    select
      ${columns},
      strict_word_similarity(${normalizedQuery}, ${ingredientAliases.alias}) as "score"
    ${aliasesWithIngredients}
    where ${normalizedQuery} <<% ${ingredientAliases.alias}
      and not exists (select 1 from substring_matches)
  `;
}

// DB: db.execute() returns untyped rows. db.execute<Row>() would only assert
// the type, so a typo in a column alias would surface later as undefined.
// Parsing checks the shape where the data enters, at a few milliseconds even
// for thousands of rows. node-postgres returns `real` (the score) as a number
// and booleans as booleans; bigint and numeric would arrive as strings.
const searchRowSchema = z.object({
  alias: z.string(),
  slug: z.string(),
  inciName: z.string(),
  commonName: z.string().nullable(),
  isFragrance: z.boolean(),
  isPotentialIrritant: z.boolean(),
  activeClassName: z.string().nullable(),
  /** Only for similar aliases; null for aliases that contain the query. */
  score: z.number().nullable(),
});

export const searchRowsSchema = z.array(searchRowSchema);

export type SearchRow = z.infer<typeof searchRowSchema>;
