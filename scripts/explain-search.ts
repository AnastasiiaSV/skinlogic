/**
 * Measures the encyclopedia search with EXPLAIN ANALYZE, on the seed data and
 * on synthetic data, with and without the trigram index, and writes a
 * markdown report:
 *
 *   pnpm db:explain-search docs/perf/<report>.md
 *
 * Runs only against a local database. Everything it writes happens in one
 * transaction that always ends in ROLLBACK.
 */
import "@/lib/env/load";

import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { performance } from "node:perf_hooks";

import { sql, type SQL } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { PgDialect } from "drizzle-orm/pg-core";
import { z } from "zod";

import { db } from "@/lib/db";
import { ingredientAliases } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { displayName } from "@/lib/ingredients/display";
import { normalizeIngredientName } from "@/lib/ingredients/normalize";
import {
  escapeLikePattern,
  getSearchMode,
  rankSearchResults,
  SEARCH_MIN_QUERY_LENGTH,
} from "@/lib/ingredients/search";
import {
  buildIngredientSearchQuery,
  searchRowsSchema,
} from "@/lib/ingredients/search-query";

import { assertLocalDatabaseUrl } from "./local-database";

/**
 * `expectedSlugs`: every slug the search must return on the seed, in order.
 * The script fails otherwise: a regression check of the SQL until there are
 * tests against a database.
 */
const SEARCH_QUERIES: readonly {
  query: string;
  kind: string;
  expectedSlugs?: string[];
}[] = [
  { query: "niacinamide", kind: "exact" },
  {
    query: "sodium hya",
    kind: "prefix",
    // Not the other "sodium …" aliases: similarity is only a fallback.
    expectedSlugs: ["sodium-hyaluronate"],
  },
  { query: "glycer", kind: "substring, many matches" },
  { query: "hydrogenated castor", kind: "several words" },
  { query: "qzx", kind: "no match" },
  { query: "ac", kind: "2 characters" },
  { query: "a", kind: "1 character" },
  {
    query: "niacinamid",
    kind: "typo: missing letter",
    expectedSlugs: ["niacinamide"],
  },
  {
    query: "salicilic",
    kind: "typo: i for y",
    expectedSlugs: ["salicylic-acid"],
  },
  {
    query: "hyaluronik acid",
    kind: "typo: k for c",
    expectedSlugs: ["hyaluronic-acid"],
  },
];

/** Queries for the comparison of similarity operators and thresholds. */
const THRESHOLD_QUERIES = [
  "niacinamide",
  "sodium hya",
  "glycer",
  "hydrogenated castor",
  "qzx",
  "niacinamid",
  "salicilic",
  "hyaluronik acid",
  "retinol",
  "vitamin c",
  "panthenl",
];

const TOP_SLUGS = 5;
const WARMUP_RUNS = 1;
const MEASURED_RUNS = 5;

const SYNTHETIC_INGREDIENTS = 10_000;
const ALIASES_PER_INGREDIENT = 10;
const SYNTHETIC_ALIASES = SYNTHETIC_INGREDIENTS * ALIASES_PER_INGREDIENT;
const RANDOM_SEED = 0.42;

// Synthetic aliases are 2–3 of these words plus a number. No shared prefix:
// it would put the same trigrams in every row and distort selectivity.
// "niacinamide" and "salicylic" are left out so that those queries stay as
// selective as they are on the real data.
const INCI_FRAGMENTS = [
  "sodium", "potassium", "hyaluronate", "glyceryl", "stearate", "peg",
  "hydrogenated", "castor", "oil", "seed", "leaf", "extract", "acid",
  "ascorbyl", "phosphate", "glucoside", "cetearyl", "alcohol", "polysorbate",
  "caprylic", "capric", "triglyceride", "dimethicone", "tocopheryl", "acetate",
  "citrate", "lactate", "benzoate", "laureth", "sulfate", "cocamidopropyl",
  "betaine", "butylene", "glycol", "propanediol", "ethylhexyl", "palmitate",
  "xanthan", "gum", "chloride",
]; // prettier-ignore

/** Must match the index in lib/db/schema.ts; checked when it is rebuilt. */
const SEARCH_INDEX = "ingredient_aliases_alias_trgm_idx";

const STRICT_THRESHOLD_SETTING = "pg_trgm.strict_word_similarity_threshold";
const WORD_THRESHOLD_SETTING = "pg_trgm.word_similarity_threshold";

type Connection = NodePgDatabase;

// Renders SQL objects to text and parameters, the way the driver sends them.
const dialect = new PgDialect();

async function main() {
  const reportPath = process.argv[2];
  if (reportPath === undefined) {
    throw new Error(
      "Usage: pnpm db:explain-search <report.md>, e.g. docs/perf/search-1-trgm.md",
    );
  }

  // Before the first query: the pool connects lazily.
  assertLocalDatabaseUrl(env.DATABASE_URL);

  // DB: one dedicated connection. BEGIN and ROLLBACK only cover statements
  // sent over the same connection, and a pool may pick a different one each time.
  const client = await db.$client.connect();
  try {
    const conn = drizzle({ client });

    // Before: fresh statistics and compact indexes for the baseline, whatever
    // earlier runs left behind. After: see the finally block below.
    await compactTables(conn);
    const countsBefore = await countRows(conn);

    let measurement: Measurement;
    await conn.execute(sql`begin`);
    try {
      measurement = await measure(conn);
    } finally {
      // No COMMIT anywhere in this script: whatever happened above, every row
      // it inserted is discarded here, and the dropped index comes back.
      await conn.execute(sql`rollback`);
      // DB: ROLLBACK leaves the inserted rows behind as dead tuples and the
      // indexes grown by 100 000 entries, and the ANALYZE inside the
      // transaction wrote the row and page counts in pg_class in place, which
      // ROLLBACK does not undo. Without this the next run would measure "real
      // data" on bloated tables with synthetic statistics.
      await compactTables(conn);
    }

    const countsAfter = await countRows(conn);
    if (
      countsAfter.ingredients !== countsBefore.ingredients ||
      countsAfter.aliases !== countsBefore.aliases
    ) {
      throw new Error(
        `Row counts changed: before ${JSON.stringify(countsBefore)}, after ${JSON.stringify(countsAfter)}`,
      );
    }

    await mkdir(dirname(reportPath), { recursive: true });
    await writeFile(reportPath, renderReport(measurement, countsAfter));
    console.log(`Report written to ${reportPath}`);
  } finally {
    client.release();
  }
}

interface Measurement {
  postgresVersion: string;
  strictThreshold: string;
  sampleQuery: { sql: string; params: unknown[] };
  realWithIndex: DatasetResult;
  realWithoutIndex: DatasetResult;
  syntheticWithoutIndex: DatasetResult;
  syntheticWithIndex: DatasetResult;
  indexBuilds: IndexBuild[];
  thresholdComparison: ThresholdComparison;
}

interface DatasetResult {
  stats: DatasetStats;
  queries: QueryResult[];
}

async function measure(conn: Connection): Promise<Measurement> {
  const versionRows = z
    .array(z.object({ version: z.string() }))
    .parse((await conn.execute(sql`select version()`)).rows);

  // DB: Postgres loads the pg_trgm library on its first function call; until
  // then its settings (the thresholds) do not exist for current_setting().
  await conn.execute(sql`select strict_word_similarity('', '')`);
  const strictThreshold = await currentSetting(conn, STRICT_THRESHOLD_SETTING);

  const realWithIndex = await measureDataset(conn, { topSlugs: true });
  const thresholdComparison = await compareThresholds(conn);

  const searchIndexDefinition = await readSearchIndexDefinition(conn);
  await dropSearchIndexes(conn);
  const realWithoutIndex = await measureDataset(conn);

  await insertSyntheticData(conn);
  await conn.execute(sql`analyze ingredients, ingredient_aliases`);
  const syntheticWithoutIndex = await measureDataset(conn);

  const indexBuilds = await createSearchIndexes(conn, searchIndexDefinition);
  await conn.execute(sql`analyze ingredients, ingredient_aliases`);
  const syntheticWithIndex = await measureDataset(conn);

  const expected = {
    ingredients: realWithIndex.stats.counts.ingredients + SYNTHETIC_INGREDIENTS,
    aliases: realWithIndex.stats.counts.aliases + SYNTHETIC_ALIASES,
  };
  const actual = syntheticWithIndex.stats.counts;
  if (
    actual.ingredients !== expected.ingredients ||
    actual.aliases !== expected.aliases
  ) {
    throw new Error(
      `Expected ${JSON.stringify(expected)} rows after the synthetic insert, got ${JSON.stringify(actual)}`,
    );
  }

  return {
    postgresVersion: versionRows[0]?.version ?? "unknown",
    strictThreshold,
    sampleQuery: dialect.sqlToQuery(buildIngredientSearchQuery("salicilic")),
    realWithIndex,
    realWithoutIndex,
    syntheticWithoutIndex,
    syntheticWithIndex,
    indexBuilds,
    thresholdComparison,
  };
}

async function measureDataset(
  conn: Connection,
  { topSlugs = false }: { topSlugs?: boolean } = {},
): Promise<DatasetResult> {
  const stats = await readDatasetStats(conn);
  const aliasIndexNames = new Set(stats.aliasIndexes.map(({ name }) => name));

  const queries: QueryResult[] = [];
  for (const { query, kind, expectedSlugs } of SEARCH_QUERIES) {
    const result = await measureQuery(conn, query, kind, aliasIndexNames);
    if (topSlugs) {
      result.topSlugs = await searchTopSlugs(conn, query);
      if (
        expectedSlugs !== undefined &&
        result.topSlugs?.join() !== expectedSlugs.join()
      ) {
        throw new Error(
          `"${query}" found ${JSON.stringify(result.topSlugs)}, expected ${JSON.stringify(expectedSlugs)}`,
        );
      }
    }
    queries.push(result);
  }
  return { stats, queries };
}

/**
 * The first slugs the encyclopedia shows for the query: the same statement and
 * ranking as searchIngredients. Null for a query the app does not search.
 */
async function searchTopSlugs(
  conn: Connection,
  rawQuery: string,
): Promise<string[] | null> {
  if (getSearchMode(rawQuery) !== "search") {
    return null;
  }
  const normalizedQuery = normalizeIngredientName(rawQuery);
  const result = await conn.execute(
    buildIngredientSearchQuery(normalizedQuery),
  );
  const rows = searchRowsSchema.parse(result.rows);
  return rankSearchResults(
    rows.map((row) => ({
      alias: row.alias,
      score: row.score,
      entry: { slug: row.slug, name: displayName(row) },
    })),
    normalizedQuery,
  )
    .slice(0, TOP_SLUGS)
    .map(({ slug }) => slug);
}

// --- Synthetic data -------------------------------------------------------

async function insertSyntheticData(conn: Connection): Promise<void> {
  // DB: random() is a per-connection generator; setseed makes every run
  // insert the same aliases.
  await conn.execute(sql`select setseed(${RANDOM_SEED})`);

  // DB: identity columns take ids from sequences, and sequences are not
  // transactional: ROLLBACK keeps them advanced. Every run moves the next
  // ingredient id up by 10 000 and the next alias id by 100 000. Harmless:
  // ids must be unique, not contiguous.
  //
  // One statement for both tables: the data-modifying CTE inserts the
  // ingredients and hands their ids to the alias insert.
  // `generated` is MATERIALIZED so each alias is computed once and the same
  // value goes into alias and label (random() is volatile).
  // The suffix id * 10 + k is unique because k < 10, which satisfies UNIQUE(alias).
  // The words are lowercase and single-spaced, which satisfies the CHECK that
  // aliases are normalized.
  const result = await conn.execute(sql`
    with vocabulary as (
      select ${sql.param(INCI_FRAGMENTS)}::text[] as words
    ),
    new_ingredients as (
      insert into ingredients (slug, inci_name, description)
      select
        'perf-' || g,
        'Perf Ingredient ' || g,
        'Synthetic row for search measurements.'
      from generate_series(1, ${SYNTHETIC_INGREDIENTS}) as g
      returning id
    ),
    generated as materialized (
      select
        i.id as ingredient_id,
        concat_ws(
          ' ',
          v.words[1 + floor(random() * cardinality(v.words))::int],
          v.words[1 + floor(random() * cardinality(v.words))::int],
          case when random() < 0.5
            then v.words[1 + floor(random() * cardinality(v.words))::int]
          end,
          i.id * ${ALIASES_PER_INGREDIENT} + k
        ) as alias
      from new_ingredients as i
      cross join generate_series(0, ${ALIASES_PER_INGREDIENT - 1}) as k
      cross join vocabulary as v
    )
    insert into ingredient_aliases (ingredient_id, alias, label)
    select ingredient_id, alias, alias from generated
  `);

  if (result.rowCount !== SYNTHETIC_ALIASES) {
    throw new Error(
      `Inserted ${result.rowCount} synthetic aliases, expected ${SYNTHETIC_ALIASES}`,
    );
  }
}

// A GIN index that exists during a bulk insert does not take the new entries
// into its main structure: with fastupdate they queue in a pending list, and
// queries right after the insert would scan that list too. The search index is
// therefore dropped before the synthetic insert and built after it, which also
// measures the build. ROLLBACK brings the original index back.

interface IndexBuild {
  name: string;
  durationMs: number;
  size: string;
}

/** Fails if the index is missing: the report would otherwise be "with index" in name only. */
async function readSearchIndexDefinition(conn: Connection): Promise<string> {
  const result = await conn.execute(
    sql`select pg_get_indexdef(to_regclass(${SEARCH_INDEX})) as definition`,
  );
  const [row] = z
    .tuple([z.object({ definition: z.string().nullable() })])
    .parse(result.rows);
  if (row.definition === null) {
    throw new Error(`Index ${SEARCH_INDEX} not found: run pnpm db:migrate`);
  }
  return row.definition;
}

async function dropSearchIndexes(conn: Connection): Promise<void> {
  await conn.execute(sql`drop index ${sql.identifier(SEARCH_INDEX)}`);
}

async function createSearchIndexes(
  conn: Connection,
  expectedDefinition: string,
): Promise<IndexBuild[]> {
  const startedAt = performance.now();
  // The same index as the migration; the definition check below catches drift.
  await conn.execute(sql`
    create index ${sql.identifier(SEARCH_INDEX)}
    on ${ingredientAliases} using gin (${sql.identifier(ingredientAliases.alias.name)} gin_trgm_ops)
  `);
  const durationMs = performance.now() - startedAt;

  const definition = await readSearchIndexDefinition(conn);
  if (definition !== expectedDefinition) {
    throw new Error(
      `The rebuilt index differs from the migrated one:\n  ${definition}\n  ${expectedDefinition}`,
    );
  }

  const sizeRows = await conn.execute(
    sql`select pg_size_pretty(pg_relation_size(to_regclass(${SEARCH_INDEX}))) as size`,
  );
  const [{ size }] = z
    .tuple([z.object({ size: z.string() })])
    .parse(sizeRows.rows);

  return [{ name: SEARCH_INDEX, durationMs, size }];
}

// --- Thresholds -----------------------------------------------------------

interface ThresholdVariant {
  label: string;
  setting: string;
  threshold: string;
  matches: (query: string) => SQL;
  similarity: (query: string) => SQL;
}

const alias = ingredientAliases.alias;

/** The variants considered for the fuzzy part of the search; the last one is used. */
const THRESHOLD_VARIANTS: ThresholdVariant[] = [
  {
    label: "`<%`, 0.6 (default)",
    setting: WORD_THRESHOLD_SETTING,
    threshold: "0.6",
    matches: (query) => sql`${query} <% ${alias}`,
    similarity: (query) => sql`word_similarity(${query}, ${alias})`,
  },
  {
    label: "`<%`, 0.5",
    setting: WORD_THRESHOLD_SETTING,
    threshold: "0.5",
    matches: (query) => sql`${query} <% ${alias}`,
    similarity: (query) => sql`word_similarity(${query}, ${alias})`,
  },
  {
    label: "`<<%` strict, 0.5 (default, used)",
    setting: STRICT_THRESHOLD_SETTING,
    threshold: "0.5",
    matches: (query) => sql`${query} <<% ${alias}`,
    similarity: (query) => sql`strict_word_similarity(${query}, ${alias})`,
  },
];

interface ThresholdComparison {
  variants: string[];
  /** Per query, per variant: the similar aliases that do not contain the query. */
  rows: { query: string; matches: string[][] }[];
}

/**
 * Which aliases each variant adds on the real data beyond LIKE. Thresholds
 * are set with set_config(…, true), which lasts until the end of the
 * transaction; the original values are restored afterwards, so the
 * measurements that follow use the defaults.
 */
async function compareThresholds(
  conn: Connection,
): Promise<ThresholdComparison> {
  const settings = [...new Set(THRESHOLD_VARIANTS.map((v) => v.setting))];
  const originals = new Map<string, string>();
  for (const setting of settings) {
    originals.set(setting, await currentSetting(conn, setting));
  }

  const rows: ThresholdComparison["rows"] = THRESHOLD_QUERIES.map((query) => ({
    query,
    matches: [],
  }));
  for (const variant of THRESHOLD_VARIANTS) {
    await setLocal(conn, variant.setting, variant.threshold);
    for (const row of rows) {
      row.matches.push(await similarAliases(conn, row.query, variant));
    }
  }

  for (const [setting, value] of originals) {
    await setLocal(conn, setting, value);
  }

  return { variants: THRESHOLD_VARIANTS.map((v) => v.label), rows };
}

async function similarAliases(
  conn: Connection,
  rawQuery: string,
  variant: ThresholdVariant,
): Promise<string[]> {
  const query = normalizeIngredientName(rawQuery);
  const result = await conn.execute(sql`
    select ${alias} as alias, ${variant.similarity(query)} as score
    from ${ingredientAliases}
    where ${variant.matches(query)}
      and ${alias} not like ${`%${escapeLikePattern(query)}%`}
    order by score desc, alias
  `);
  return z
    .array(z.object({ alias: z.string(), score: z.number() }))
    .parse(result.rows)
    .map((row) => `${row.alias} (${row.score.toFixed(2)})`);
}

async function currentSetting(
  conn: Connection,
  setting: string,
): Promise<string> {
  const result = await conn.execute(
    sql`select current_setting(${setting}) as value`,
  );
  const [row] = z.tuple([z.object({ value: z.string() })]).parse(result.rows);
  return row.value;
}

async function setLocal(conn: Connection, setting: string, value: string) {
  // DB: set_config(…, true) is SET LOCAL: the value ends with the transaction.
  await conn.execute(sql`select set_config(${setting}, ${value}, true)`);
}

// --- Measuring one query --------------------------------------------------

interface PlanNode {
  "Node Type": string;
  "Parallel Aware"?: boolean;
  "Relation Name"?: string;
  "Index Name"?: string;
  "Actual Rows": number;
  "Actual Loops": number;
  "Shared Hit Blocks": number;
  "Shared Read Blocks": number;
  Filter?: string;
  "Index Cond"?: string;
  "Recheck Cond"?: string;
  Plans?: PlanNode[];
}

const planNodeSchema: z.ZodType<PlanNode> = z.lazy(() =>
  z.object({
    "Node Type": z.string(),
    "Parallel Aware": z.boolean().optional(),
    "Relation Name": z.string().optional(),
    "Index Name": z.string().optional(),
    "Actual Rows": z.number(),
    "Actual Loops": z.number(),
    "Shared Hit Blocks": z.number(),
    "Shared Read Blocks": z.number(),
    Filter: z.string().optional(),
    "Index Cond": z.string().optional(),
    "Recheck Cond": z.string().optional(),
    Plans: z.array(planNodeSchema).optional(),
  }),
);

const explainJsonRowsSchema = z.tuple([
  z.object({
    "QUERY PLAN": z.tuple([
      z.object({
        Plan: planNodeSchema,
        "Planning Time": z.number(),
        "Execution Time": z.number(),
      }),
    ]),
  }),
]);

const explainTextRowsSchema = z.array(z.object({ "QUERY PLAN": z.string() }));

type ExplainRun = z.infer<typeof explainJsonRowsSchema>[0]["QUERY PLAN"][0];

interface QueryResult {
  query: string;
  kind: string;
  rows: number;
  accessPath: string;
  executionMs: number;
  planningMs: number;
  sharedHit: number;
  sharedRead: number;
  textPlan: string;
  /** Only for the real data with the index; null when the app does not search the query. */
  topSlugs?: string[] | null;
}

async function measureQuery(
  conn: Connection,
  rawQuery: string,
  kind: string,
  aliasIndexNames: ReadonlySet<string>,
): Promise<QueryResult> {
  const normalizedQuery = normalizeIngredientName(rawQuery);
  // The SQL object keeps the values as bound parameters, so Postgres receives
  // the exact statement and parameters the app sends.
  const statement = buildIngredientSearchQuery(normalizedQuery);

  for (let i = 0; i < WARMUP_RUNS; i++) {
    await explainJson(conn, statement);
  }
  const runs: ExplainRun[] = [];
  for (let i = 0; i < MEASURED_RUNS; i++) {
    runs.push(await explainJson(conn, statement));
  }

  for (const run of runs) {
    assertCustomPlan(run.Plan, normalizedQuery);
  }

  // Rows, plan shape and buffers come from the run with the median execution time.
  const byExecution = runs.toSorted(
    (a, b) => a["Execution Time"] - b["Execution Time"],
  );
  const medianRun = byExecution[Math.floor(byExecution.length / 2)];
  if (medianRun === undefined) {
    throw new Error("No measured runs");
  }

  return {
    query: rawQuery,
    kind,
    rows: medianRun.Plan["Actual Rows"],
    accessPath: aliasAccessPath(medianRun.Plan, aliasIndexNames),
    executionMs: medianRun["Execution Time"],
    planningMs: median(runs.map((run) => run["Planning Time"])),
    sharedHit: medianRun.Plan["Shared Hit Blocks"],
    sharedRead: medianRun.Plan["Shared Read Blocks"],
    textPlan: await explainText(conn, statement),
  };
}

async function explainJson(
  conn: Connection,
  statement: SQL,
): Promise<ExplainRun> {
  const result = await conn.execute(
    sql`explain (analyze, buffers, format json) ${statement}`,
  );
  return explainJsonRowsSchema.parse(result.rows)[0]["QUERY PLAN"][0];
}

async function explainText(conn: Connection, statement: SQL): Promise<string> {
  const result = await conn.execute(
    sql`explain (analyze, buffers) ${statement}`,
  );
  return explainTextRowsSchema
    .parse(result.rows)
    .map((row) => row["QUERY PLAN"])
    .join("\n");
}

/**
 * Selectivity estimates depend on the values, so the plan must be a custom
 * plan, built for the actual parameters. node-postgres sends an unnamed
 * prepared statement, which Postgres plans at bind time with the values; then
 * the plan shows them as literals. A generic plan would show $1, $2 instead.
 *
 * Checks the LIKE pattern and, from SEARCH_MIN_QUERY_LENGTH characters, the
 * operand of the similarity operator. Postgres may flip the operator for an
 * index (`alias %>> 'q'` instead of `'q' <<% alias`), so only the literal is
 * looked for.
 */
function assertCustomPlan(plan: PlanNode, normalizedQuery: string) {
  const conditions = planNodes(plan).flatMap((node) =>
    [node.Filter, node["Index Cond"], node["Recheck Cond"]].filter(
      (condition) => condition !== undefined,
    ),
  );
  const fail = (problem: string) => {
    throw new Error(
      `${problem} in the plan for "${normalizedQuery}": ${conditions.join("; ")}`,
    );
  };

  if (conditions.some((condition) => /\$\d/.test(condition))) {
    fail("Generic plan");
  }
  const literals = [`'%${escapeLikePattern(normalizedQuery)}%'::text`];
  if (normalizedQuery.length >= SEARCH_MIN_QUERY_LENGTH) {
    literals.push(`'${normalizedQuery}'::text`);
  }
  for (const literal of literals) {
    if (!conditions.some((condition) => condition.includes(literal))) {
      fail(`No ${literal}`);
    }
  }
}

/**
 * The nodes that read ingredient_aliases, e.g.
 * "Bitmap Heap Scan → Bitmap Index Scan (idx) → Seq Scan (never executed)".
 * A node that never ran is one the One-Time Filter skipped.
 */
function aliasAccessPath(
  plan: PlanNode,
  aliasIndexNames: ReadonlySet<string>,
): string {
  return planNodes(plan)
    .filter(
      (node) =>
        node["Relation Name"] === "ingredient_aliases" ||
        node["Node Type"] === "BitmapOr" ||
        node["Node Type"] === "BitmapAnd" ||
        (node["Index Name"] !== undefined &&
          aliasIndexNames.has(node["Index Name"])),
    )
    .map((node) => {
      const parallel = node["Parallel Aware"] === true ? "Parallel " : "";
      const index =
        node["Index Name"] === undefined ? "" : ` (${node["Index Name"]})`;
      const skipped = node["Actual Loops"] === 0 ? " (never executed)" : "";
      return `${parallel}${node["Node Type"]}${index}${skipped}`;
    })
    .join(" → ");
}

/** Every node of the plan, parents before children. */
function planNodes(node: PlanNode): PlanNode[] {
  return [node, ...(node.Plans ?? []).flatMap(planNodes)];
}

function median(values: number[]): number {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const upper = sorted[middle];
  const lower = sorted[sorted.length % 2 === 0 ? middle - 1 : middle];
  if (upper === undefined || lower === undefined) {
    throw new Error("median() of an empty list");
  }
  return (lower + upper) / 2;
}

// --- Database state -------------------------------------------------------

interface RowCounts {
  ingredients: number;
  aliases: number;
}

interface DatasetStats {
  counts: RowCounts;
  tables: { name: string; tableSize: string; indexesSize: string }[];
  aliasIndexes: { name: string; size: string }[];
}

/**
 * Brings both tables back to the size and statistics of their live rows.
 * Changes no data, and takes moments on the seed.
 */
async function compactTables(conn: Connection): Promise<void> {
  // DB: VACUUM cannot run inside a transaction block. It removes dead rows,
  // gives trailing empty pages back to the OS and, with ANALYZE, recomputes
  // the planner statistics.
  await conn.execute(sql`vacuum (analyze) ingredients, ingredient_aliases`);
  // DB: VACUUM only marks dead index entries as reusable; the index files keep
  // their size. REINDEX builds them again from the live rows.
  await conn.execute(sql`reindex table ingredients`);
  await conn.execute(sql`reindex table ingredient_aliases`);
}

async function countRows(conn: Connection): Promise<RowCounts> {
  const result = await conn.execute(sql`
    select
      (select count(*)::int from ingredients) as ingredients,
      (select count(*)::int from ingredient_aliases) as aliases
  `);
  const [counts] = z
    .tuple([z.object({ ingredients: z.number(), aliases: z.number() })])
    .parse(result.rows);
  return counts;
}

async function readDatasetStats(conn: Connection): Promise<DatasetStats> {
  const tables = await conn.execute(sql`
    select
      relname as name,
      pg_size_pretty(pg_relation_size(oid)) as "tableSize",
      pg_size_pretty(pg_indexes_size(oid)) as "indexesSize"
    from pg_class
    where oid in ('ingredients'::regclass, 'ingredient_aliases'::regclass)
    order by relname
  `);
  const aliasIndexes = await conn.execute(sql`
    select
      indexrelid::regclass::text as name,
      pg_size_pretty(pg_relation_size(indexrelid)) as size
    from pg_index
    where indrelid = 'ingredient_aliases'::regclass
    order by 1
  `);

  return {
    counts: await countRows(conn),
    tables: z
      .array(
        z.object({
          name: z.string(),
          tableSize: z.string(),
          indexesSize: z.string(),
        }),
      )
      .parse(tables.rows),
    aliasIndexes: z
      .array(z.object({ name: z.string(), size: z.string() }))
      .parse(aliasIndexes.rows),
  };
}

// --- Report ---------------------------------------------------------------

function renderReport(measurement: Measurement, counts: RowCounts): string {
  const real = measurement.realWithIndex;
  const synthetic = measurement.syntheticWithIndex;

  return `# Encyclopedia search: EXPLAIN ANALYZE

Generated by \`pnpm db:explain-search\` (scripts/explain-search.ts).

- **Date:** ${new Date().toISOString()}
- **Postgres:** ${measurement.postgresVersion}
- **Similarity:** \`<<%\` (strict_word_similarity), \`${STRICT_THRESHOLD_SETTING}\` = ${measurement.strictThreshold}
- **Real data (seed):** ${formatCounts(real.stats.counts)}
- **Synthetic data:** the seed plus ${SYNTHETIC_INGREDIENTS.toLocaleString("en")} ingredients with ${ALIASES_PER_INGREDIENT} aliases each: ${formatCounts(synthetic.stats.counts)}
- **Runs:** ${WARMUP_RUNS} warm-up and ${MEASURED_RUNS} measured runs of \`EXPLAIN (ANALYZE, BUFFERS)\` per query. Execution time is the median; rows, access path and buffers come from the median run; planning time is the median of all runs.
- **Before and after the run:** \`VACUUM (ANALYZE)\` and \`REINDEX\` of both tables; the measurements run between them in one transaction that ends in ROLLBACK. Row counts match the ones before the run (${formatCounts(counts)}).

> **How to read these numbers.** Measured on a local Postgres in Docker, so
> they are useful for comparing runs of this script with each other, not as
> absolute values. The synthetic rows are uncommitted rows of the script's own
> transaction (it always rolls back): their pages are not all-visible, and
> every row's visibility is checked against the transaction, which a
> committed table would not need.
>
> **Short queries.** The app does not send queries under
> ${SEARCH_MIN_QUERY_LENGTH} characters to the database (marked "not sent" below).
> They are measured for comparison with the baseline; for them the statement
> has only the LIKE condition.
>
> **Why the index helps selective queries most.** Buffers count the 8 kB pages
> a query touched, which is steadier than milliseconds. A trigram index
> replaces reading the whole table with reading the index, but every alias it
> finds is still read from the table (Bitmap Heap Scan) and joined. A query
> that matches a few rows touches a few pages; one that matches thousands
> still reads most of the table, so its buffers and time barely drop. On the
> synthetic data, built from only ${INCI_FRAGMENTS.length} words, a substring
> such as \`glycer\` matches about one alias in eight, so its rows are spread
> over nearly every page: the planner, which costs plans in pages, finds the
> index and the sequential scan about equal, and either way the time stays
> close to the baseline.

## Query

The statement \`searchIngredients\` sends, built by \`buildIngredientSearchQuery\`,
shown for \`salicilic\`. The first branch finds the aliases that contain the
query; the second, similar aliases, runs only when the first found nothing.
Its \`not exists\` is an InitPlan with a One-Time Filter, so after a LIKE
match the plans below show that branch as "never executed".

\`\`\`sql
${measurement.sampleQuery.sql.trim()}
\`\`\`

Parameters: ${measurement.sampleQuery.params.map((param) => `\`${String(param)}\``).join(", ")}.
"Rows" below are the alias matches the statement returns, before ranking and
the 50-result cap in TypeScript.

Each plan is checked to be a custom plan: its conditions show the LIKE
pattern and the similarity operand as literals, not \`$1\`, so the planner
estimated selectivity for the actual values.

## Index build on the synthetic data

The search index is dropped before the synthetic insert and built after it.

| Index | CREATE INDEX, ms | Size |
|---|---:|---:|
${measurement.indexBuilds.map((build) => `| \`${build.name}\` | ${build.durationMs.toFixed(0)} | ${build.size} |`).join("\n")}

## Real data (seed), with the index

${renderDataset(real)}

## Real data (seed), without the index

${renderDataset(measurement.realWithoutIndex)}

## Synthetic data, without the index

${renderDataset(measurement.syntheticWithoutIndex)}

## Synthetic data, with the index

${renderDataset(synthetic)}

## Similarity operators and thresholds (real data)

The aliases each variant finds beyond LIKE, i.e. similar aliases that do not
contain the query, with their similarity. Thresholds are set with
\`set_config(…, true)\` inside the transaction.

${renderThresholdComparison(measurement.thresholdComparison)}

## Plans

One extra \`EXPLAIN (ANALYZE, BUFFERS)\` run per query, after the measured ones.

### Real data (seed), with the index

${renderPlans(real.queries)}

### Real data (seed), without the index

${renderPlans(measurement.realWithoutIndex.queries)}

### Synthetic data, without the index

${renderPlans(measurement.syntheticWithoutIndex.queries)}

### Synthetic data, with the index

${renderPlans(synthetic.queries)}
`;
}

function formatCounts(counts: RowCounts): string {
  return `${counts.ingredients.toLocaleString("en")} ingredients, ${counts.aliases.toLocaleString("en")} aliases`;
}

function queryCase(result: QueryResult): string {
  return getSearchMode(result.query) === "search"
    ? result.kind
    : `${result.kind}, not sent`;
}

function renderDataset({ stats, queries }: DatasetResult): string {
  const tables = stats.tables.map(
    (table) =>
      `| \`${table.name}\` | ${table.tableSize} | ${table.indexesSize} |`,
  );
  const indexes = stats.aliasIndexes.map(
    (index) => `| \`${index.name}\` | ${index.size} |`,
  );
  const withTopSlugs = queries.some((result) => result.topSlugs !== undefined);
  const results = queries.map((result) => {
    const cells = [
      `\`${result.query}\``,
      queryCase(result),
      result.rows.toLocaleString("en"),
      result.accessPath,
      result.executionMs.toFixed(3),
      result.planningMs.toFixed(3),
      `${result.sharedHit} / ${result.sharedRead}`,
    ];
    if (withTopSlugs) {
      cells.push(
        result.topSlugs === null || result.topSlugs === undefined
          ? "—"
          : result.topSlugs.join(", ") || "(none)",
      );
    }
    return `| ${cells.join(" | ")} |`;
  });

  const header = withTopSlugs
    ? `| Query | Case | Rows | Access to \`ingredient_aliases\` | Execution, ms | Planning, ms | Buffers hit / read | First ${TOP_SLUGS} slugs after ranking |
|---|---|---:|---|---:|---:|---:|---|`
    : `| Query | Case | Rows | Access to \`ingredient_aliases\` | Execution, ms | Planning, ms | Buffers hit / read |
|---|---|---:|---|---:|---:|---:|`;

  return `| Table | Table size | Indexes size |
|---|---:|---:|
${tables.join("\n")}

| Index on \`ingredient_aliases\` | Size |
|---|---:|
${indexes.join("\n")}

${header}
${results.join("\n")}`;
}

function renderThresholdComparison({
  variants,
  rows,
}: ThresholdComparison): string {
  const lines = rows.map(
    ({ query, matches }) =>
      `| \`${query}\` | ${matches.map((aliases) => aliases.join(", ") || "—").join(" | ")} |`,
  );
  return `| Query | ${variants.join(" | ")} |
|---|${variants.map(() => "---").join("|")}|
${lines.join("\n")}`;
}

function renderPlans(queries: QueryResult[]): string {
  return queries
    .map(
      (result) => `<details>
<summary><code>${result.query}</code> (${queryCase(result)})</summary>

\`\`\`
${result.textPlan}
\`\`\`

</details>`,
    )
    .join("\n\n");
}

main()
  .catch((error: unknown) => {
    console.error("explain-search failed:", error);
    process.exitCode = 1;
  })
  // The pool keeps the process alive until it is closed.
  .finally(() => db.$client.end());
