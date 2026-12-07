# 0001: Drizzle over Prisma

Status: Accepted · Date: 2026-12-07

## Context

The application needs typed access to PostgreSQL and versioned migrations. The schema relies on PostgreSQL features such as `CHECK` constraints and indexes on expressions. Some queries are planned as hand-written SQL: saving a product together with its ingredients, and fuzzy search with `pg_trgm`.

The project is also meant to show SQL skills, so the SQL should be easy to see and review.

## Decision

Use Drizzle ORM with drizzle-kit and the `pg` driver.

- The schema is TypeScript (`lib/db/schema.ts`), and row types are inferred from it without a code generation step.
- drizzle-kit generates migrations as SQL files. They are reviewed and committed.
- The query builder follows SQL closely, and `sql` fragments can be used inside typed queries. The seed uses this for `excluded.*` in upserts.

## Alternatives considered

- **Prisma.** It has a larger community, polished tooling and a higher-level API that is quicker for common queries. It also produces SQL migrations. It was rejected because its higher-level API hides more of the SQL that this project wants to keep visible. In Prisma 7, the stable version at the time, `CHECK` constraints and expression indexes also had to be added to migrations by hand. Prisma 8, then a release candidate, supports both in its schema, so this point is temporary.
- **`pg` with plain SQL.** This gives full control, but row types and migrations would have to be maintained by hand.

## Consequences

- Reading and writing queries requires knowing SQL.
- Drizzle is still before 1.0. The 1.0 release candidate changes some APIs, including relations, so an upgrade will take work.
- Extensions cannot be declared in the schema. `pg_trgm` is enabled in a custom migration.
- `$onUpdate` runs in Drizzle, not in the database. Raw SQL updates must set `updated_at` themselves.
