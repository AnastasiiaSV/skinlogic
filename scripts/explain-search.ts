/**
 * Measures the encyclopedia search with EXPLAIN ANALYZE, on the seed data and
 * on synthetic data, and writes a markdown report:
 *
 *   pnpm db:explain-search docs/perf/<report>.md
 *
 * Runs only against a local database. Everything it writes happens in one
 * transaction that always ends in ROLLBACK.
 */
import "@/lib/env/load";

import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

import { sql, type SQL } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { z } from "zod";

import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { normalizeIngredientName } from "@/lib/ingredients/normalize";
import { buildIngredientSearchQuery } from "@/lib/ingredients/search-query";

import { assertLocalDatabaseUrl } from "./local-database";

const SEARCH_QUERIES = [
  { query: "niacinamide", kind: "exact" },
  { query: "sodium hya", kind: "prefix" },
  { query: "glycer", kind: "substring, many matches" },
  { query: "hydrogenated castor", kind: "several words" },
  { query: "qzx", kind: "no match" },
  { query: "ac", kind: "2 characters" },
  { query: "a", kind: "1 character" },
  { query: "niacinamid", kind: "typo, found as a substring" },
  { query: "salicilic", kind: "typo, not found" },
] as const;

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

type Connection = NodePgDatabase;

async function main() {
  const reportPath = process.argv[2];
  if (reportPath === undefined) {
    throw new Error(
      "Usage: pnpm db:explain-search <report.md>, e.g. docs/perf/search-0-baseline.md",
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
      // it inserted is discarded here.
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
  searchSql: string;
  real: DatasetResult;
  synthetic: DatasetResult;
  indexBuilds: IndexBuild[];
}

interface DatasetResult {
  stats: DatasetStats;
  queries: QueryResult[];
}

async function measure(conn: Connection): Promise<Measurement> {
  const versionRows = z
    .array(z.object({ version: z.string() }))
    .parse((await conn.execute(sql`select version()`)).rows);

  const real = await measureDataset(conn);

  await dropSearchIndexes();
  await insertSyntheticData(conn);
  const indexBuilds = await createSearchIndexes();
  await conn.execute(sql`analyze ingredients, ingredient_aliases`);

  const synthetic = await measureDataset(conn);
  const expected = {
    ingredients: real.stats.counts.ingredients + SYNTHETIC_INGREDIENTS,
    aliases: real.stats.counts.aliases + SYNTHETIC_ALIASES,
  };
  if (
    synthetic.stats.counts.ingredients !== expected.ingredients ||
    synthetic.stats.counts.aliases !== expected.aliases
  ) {
    throw new Error(
      `Expected ${JSON.stringify(expected)} rows after the synthetic insert, got ${JSON.stringify(synthetic.stats.counts)}`,
    );
  }

  return {
    postgresVersion: versionRows[0]?.version ?? "unknown",
    searchSql: buildIngredientSearchQuery("x").toSQL().sql,
    real,
    synthetic,
    indexBuilds,
  };
}

async function measureDataset(conn: Connection): Promise<DatasetResult> {
  const stats = await readDatasetStats(conn);
  const aliasIndexNames = new Set(stats.aliasIndexes.map(({ name }) => name));

  const queries: QueryResult[] = [];
  for (const { query, kind } of SEARCH_QUERIES) {
    queries.push(await measureQuery(conn, query, kind, aliasIndexNames));
  }
  return { stats, queries };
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
// queries right after the insert would scan that list too. Search indexes are
// therefore dropped before the synthetic insert and built after it, which also
// measures the build. The search has no such index yet, so both are no-ops.

interface IndexBuild {
  name: string;
  durationMs: number;
}

async function dropSearchIndexes(): Promise<void> {
  // No search index yet.
}

async function createSearchIndexes(): Promise<IndexBuild[]> {
  // No search index yet.
  return [];
}

// --- Measuring one query --------------------------------------------------

interface PlanNode {
  "Node Type": string;
  "Parallel Aware"?: boolean;
  "Relation Name"?: string;
  "Index Name"?: string;
  "Actual Rows": number;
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
}

async function measureQuery(
  conn: Connection,
  rawQuery: string,
  kind: string,
  aliasIndexNames: ReadonlySet<string>,
): Promise<QueryResult> {
  const normalizedQuery = normalizeIngredientName(rawQuery);
  const searchQuery = buildIngredientSearchQuery(normalizedQuery);
  const pattern = String(searchQuery.toSQL().params[0]);
  // The SQL object, not a string: it keeps the pattern as a bound parameter,
  // so Postgres receives the exact statement and parameters the app sends.
  const statement = searchQuery.getSQL();

  for (let i = 0; i < WARMUP_RUNS; i++) {
    await explainJson(conn, statement);
  }
  const runs: ExplainRun[] = [];
  for (let i = 0; i < MEASURED_RUNS; i++) {
    runs.push(await explainJson(conn, statement));
  }

  for (const run of runs) {
    assertCustomPlan(run.Plan, pattern, rawQuery);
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
 * The LIKE selectivity estimate depends on the pattern, so the plan must be a
 * custom plan, built for the actual parameter value. node-postgres sends an
 * unnamed prepared statement, which Postgres plans at bind time with the
 * values; then the plan shows the pattern as a literal. A generic plan would
 * show $1 instead.
 */
function assertCustomPlan(plan: PlanNode, pattern: string, query: string) {
  const conditions = planNodes(plan).flatMap((node) =>
    [node.Filter, node["Index Cond"], node["Recheck Cond"]].filter(
      (condition) => condition !== undefined,
    ),
  );

  if (conditions.some((condition) => /\$\d/.test(condition))) {
    throw new Error(`Generic plan for "${query}": ${conditions.join("; ")}`);
  }
  if (!conditions.some((condition) => condition.includes(`'${pattern}'`))) {
    throw new Error(
      `The plan for "${query}" does not show the pattern '${pattern}': ${conditions.join("; ")}`,
    );
  }
}

/** The nodes that read ingredient_aliases, e.g. "Bitmap Heap Scan → Bitmap Index Scan (idx)". */
function aliasAccessPath(
  plan: PlanNode,
  aliasIndexNames: ReadonlySet<string>,
): string {
  return planNodes(plan)
    .filter(
      (node) =>
        node["Relation Name"] === "ingredient_aliases" ||
        (node["Index Name"] !== undefined &&
          aliasIndexNames.has(node["Index Name"])),
    )
    .map((node) => {
      const parallel = node["Parallel Aware"] === true ? "Parallel " : "";
      const index =
        node["Index Name"] === undefined ? "" : ` (${node["Index Name"]})`;
      return `${parallel}${node["Node Type"]}${index}`;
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
  const { real, synthetic } = measurement;

  return `# Encyclopedia search: EXPLAIN ANALYZE

Generated by \`pnpm db:explain-search\` (scripts/explain-search.ts).

- **Date:** ${new Date().toISOString()}
- **Postgres:** ${measurement.postgresVersion}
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

## Query

The statement \`searchIngredients\` sends, built by \`buildIngredientSearchQuery\`:

\`\`\`sql
${measurement.searchSql}
\`\`\`

\`$1\` is \`%<query>%\`: the normalized query with LIKE wildcards escaped.
"Rows" below are the alias matches the statement returns, before ranking and
the 50-result cap in TypeScript.

Each plan is checked to be a custom plan: its LIKE condition shows the
pattern as a literal, not \`$1\`, so the planner estimated selectivity for the
actual value.
${renderIndexBuilds(measurement.indexBuilds)}
## Real data (seed)

${renderDataset(real)}

## Synthetic data

${renderDataset(synthetic)}

## Plans

One extra \`EXPLAIN (ANALYZE, BUFFERS)\` run per query, after the measured ones.

### Real data (seed)

${renderPlans(real.queries)}

### Synthetic data

${renderPlans(synthetic.queries)}
`;
}

function formatCounts(counts: RowCounts): string {
  return `${counts.ingredients.toLocaleString("en")} ingredients, ${counts.aliases.toLocaleString("en")} aliases`;
}

function renderIndexBuilds(builds: IndexBuild[]): string {
  if (builds.length === 0) {
    return "";
  }
  const rows = builds.map(
    (build) => `| \`${build.name}\` | ${build.durationMs.toFixed(0)} |`,
  );
  return `
## Index builds on the synthetic data

Search indexes are dropped before the synthetic insert and built after it.

| Index | CREATE INDEX, ms |
|---|---:|
${rows.join("\n")}
`;
}

function renderDataset({ stats, queries }: DatasetResult): string {
  const tables = stats.tables.map(
    (table) =>
      `| \`${table.name}\` | ${table.tableSize} | ${table.indexesSize} |`,
  );
  const indexes = stats.aliasIndexes.map(
    (index) => `| \`${index.name}\` | ${index.size} |`,
  );
  const results = queries.map((result) =>
    [
      `\`${result.query}\``,
      result.kind,
      result.rows.toLocaleString("en"),
      result.accessPath,
      result.executionMs.toFixed(3),
      result.planningMs.toFixed(3),
      `${result.sharedHit} / ${result.sharedRead}`,
    ].join(" | "),
  );

  return `| Table | Table size | Indexes size |
|---|---:|---:|
${tables.join("\n")}

| Index on \`ingredient_aliases\` | Size |
|---|---:|
${indexes.join("\n")}

| Query | Case | Rows | Access to \`ingredient_aliases\` | Execution, ms | Planning, ms | Buffers hit / read |
|---|---|---:|---|---:|---:|---:|
${results.map((row) => `| ${row} |`).join("\n")}`;
}

function renderPlans(queries: QueryResult[]): string {
  return queries
    .map(
      (result) => `<details>
<summary><code>${result.query}</code> (${result.kind})</summary>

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
