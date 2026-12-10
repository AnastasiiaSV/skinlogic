# 0011: Encyclopedia search: trigram index, typo fallback, minimum query length

Status: Accepted · Date: 2026-12-10 · Supplements the search mechanics of [0010](0010-encyclopedia-search-in-the-url.md)

## Context

[0010](0010-encyclopedia-search-in-the-url.md) searched with `alias LIKE '%…%'` built by Drizzle. The only index on `alias` is the B-tree behind `UNIQUE`, which cannot serve a pattern that starts with `%`, so every search read the whole table, and a typo (`salicilic`) found nothing. `pnpm db:explain-search` measured the query on the seed (92 aliases) and on 100,000 synthetic aliases ([baseline](../perf/search-0-baseline.md)): on the synthetic data every query read ~1,190 pages (~15 ms), and 1–2-character queries returned up to 91,722 rows.

## Decision

- **A GIN index with `gin_trgm_ops` on `ingredient_aliases.alias`**, declared in the Drizzle schema (migration 0003). It serves `LIKE '%…%'` and the trigram similarity operators.
- **One raw-SQL statement** (the `sql` tag; Drizzle has no trigram operators): a CTE with the aliases that contain the query and, **only if it is empty**, the aliases with `query <<% alias`, i.e. `strict_word_similarity ≥ 0.5` (the default threshold), with that similarity as `score`. The `NOT EXISTS` gate runs once as an InitPlan; after a LIKE match the similarity branch is "never executed". Rows are parsed with Zod; `score` is null for LIKE rows.
- **Ranking stays a pure TypeScript function**: exact alias → prefix → substring → similar (by score) → name, at most 50.
- **Search starts at 3 characters** (`SEARCH_MIN_QUERY_LENGTH`). Shorter queries do not reach the database: the page shows the full cached list and "Type at least 3 characters to search".

| Query (ms / buffers) | Synthetic: old LIKE, no index | Synthetic: new, no index | Synthetic: new, index | Seed: old | Seed: new, no index | Seed: new, index |
|---|---:|---:|---:|---:|---:|---:|
| `niacinamide` | 15.1 / 1195 | 16.1 / 1195 | **0.26 / 30** | 0.06 / 7 | 0.09 / 7 | 0.10 / 7 |
| `sodium hya` | 17.4 / 1469 | 17.2 / 1469 | **2.6 / 543** | 0.06 / 5 | 0.08 / 5 | 0.08 / 5 |
| `glycer` | 25.8 / 1374 | 33.9 / 1374 | 23.6 / 1402 | 0.06 / 5 | 0.08 / 5 | 0.09 / 5 |
| `hydrogenated castor` | 16.2 / 1493 | 17.7 / 1493 | **4.8 / 630** | 0.05 / 5 | 0.52 / 10 | 0.51 / 10 |
| `qzx` | 14.2 / 1190 | 374.1 / 2380 | **0.06 / 12** | 0.04 / 5 | 0.30 / 10 | 0.30 / 10 |
| `niacinamid` | 17.3 / 1195 | 15.4 / 1195 | **0.21 / 26** | 0.05 / 7 | 0.09 / 7 | 0.10 / 7 |
| `salicilic` (0 rows before, 1 now) | 17.5 / 1190 | 459.7 / 2385 | **0.25 / 44** | 0.04 / 5 | 0.39 / 12 | 0.44 / 12 |
| `hyaluronik acid` | — | 534.1 / 2947 | 46.3 / 1851 | — | 0.48 / 10 | 0.49 / 10 |

Sources: [search-0-baseline.md](../perf/search-0-baseline.md) (old) and [search-1-trgm.md](../perf/search-1-trgm.md) (new), both from `pnpm db:explain-search` on local Docker; compare them with each other, not as absolute numbers. On the seed Postgres reads the 3-page table sequentially with or without the index, which is the cheaper plan.

## Alternatives considered

- **Only an index under the Drizzle `LIKE`.** Fast, but still no typo tolerance.
- **Full-text search (`tsvector`).** It splits text into dictionary words and stems them; INCI names (`hyaluronate`, `peg-40`) are not English words, and FTS matches neither substrings nor misspellings.
- **Ranking in SQL (`DISTINCT ON` + `LIMIT`).** It would duplicate the rank logic in SQL and TypeScript, and the unit tests would no longer cover the ranking users see. Not needed at this size (see Consequences).
- **`similarity` (`%`).** It compares whole strings, so a short query scores low against a longer alias: `salicilic` / `salicylic acid` = 0.35.
- **`<%` with the default 0.6.** Misses `salicilic` (`word_similarity` = 0.56).
- **`<%` with 0.5.** Finds the typos but adds the most noise (`glycer` → butylene glycol, glycolic acid). A non-default threshold needs either a transaction with `set_config` on every search (4 round trips instead of 1) or `ALTER DATABASE/ROLE … SET`, which lives outside the schema and is easy to lose on Neon.
- **Similarity always OR-ed with LIKE (no fallback).** Measured with the same script before the switch to the fallback. On the synthetic data with the index, `hydrogenated castor` returned 6,057 rows (101 now) in 102.7 ms / 1,561 buffers, `sodium hya` 6,000 rows in 73.5 ms, and `glycer` took 91.0 ms against 25.8 ms for the old Seq Scan. Without the index every query took 335–595 ms. On the seed, the first five results for `sodium hya` included sodium-ascorbyl-phosphate and sodium-laureth-sulfate. Strict similarity rewards a shared whole word, so every alias containing `sodium` passed.
- **Minimum of 2 characters.** Two characters make no trigram: `ac` returns 23,105 synthetic rows by Seq Scan, index or not.
- **Search on the client.** Every alias ships to the browser, and the payload grows with the data.

## Consequences

- **Write cost and size.** On 100,000 aliases, `CREATE INDEX` takes ~0.9 s and the index is 4.9 MB (the table is 9.5 MB); on the seed it is 40 kB. Every alias insert or update also updates the index.
- **Speed now depends on the index.** Without it, a query that LIKE misses (a typo, no match) computes similarity on every row: ~26× slower than the old LIKE (`qzx` 14 → 374 ms). Queries LIKE finds are unaffected.
- **Threshold.** The default strict threshold is 0.5, and `salicilic` scores exactly 0.50, so raising it loses that typo.
- **Fuzzy matching only on misses.** A typo that happens to be a substring of another alias gets no similar matches. Strict similarity compares whole words, so a typo in a word still being typed (`hyalor`) may match nothing until the word is complete; correct prefixes and substrings are covered by LIKE.
- **Whole-word noise remains in the fallback.** A miss that shares a whole word with many aliases returns them all, ranked last: on the seed, `vitamin c` (no alias contains it) shows other vitamins.
- **Short queries.** 1–2 characters show the full list. The seed has no alias shorter than 3 characters (the shortest is `eau`); a shorter one would be reachable only by browsing.
- **No `LIMIT` in SQL.** Worst measured cases with the index, 3+ characters, synthetic data: `glycer` returns 12,073 rows in 23.6 ms / 1,402 buffers, and `hyaluronik acid` (fallback, sharing the word "acid") 189 rows in 46.3 ms / 1,851 buffers. The `glycer` time stays close to the old Seq Scan because the synthetic aliases come from only 40 words: one alias in eight matches, the rows sit on nearly every page, and the planner, which costs plans in pages, finds the index and the sequential scan about equal. All matched rows are parsed and ranked in the app. Ranking with `LIMIT` should move to SQL once production queries routinely return thousands of rows or search latency shows it. Not now: the rank levels would exist in both SQL and TypeScript, and the unit tests would test a copy rather than what users see.
- **Production.** The migration builds the index in a transaction and blocks writes to the table meanwhile, which is fine for a few hundred rows. On a large table it would be `CREATE INDEX CONCURRENTLY` in a separate migration outside a transaction.
- **Later:** a "Did you mean" label for similar results.
