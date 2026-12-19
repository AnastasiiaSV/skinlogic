# 0015: Shelf and routine schema

Status: Accepted · Date: 2026-12-19

## Context

The shelf holds a user's products, each with its ingredients in label order. Some names on a label are not in our database ("No data"). The routine is a list of AM and PM steps whose order the user changes with up and down buttons. Next come saving a product in one raw-SQL transaction, the shelf pages, the routine check for active-class conflicts and an AI analysis cache keyed by composition. Each user sees and changes only their own data.

## Decision

- **`products`**: a uuid id, because it appears in URLs and must neither be guessable nor reveal how many products exist. `user_id` references `users` with CASCADE. No uniqueness on name or composition: two products with the same composition are legitimate.
- **`ingredients_hash`** is SHA-256 of `"v1\n"` followed by the normalized names in label order, joined with `"\n"`, computed in application code. A CHECK enforces 64 lowercase hex characters. Order is kept because on a label it reflects concentration. Names are hashed, not ids, because a "No data" ingredient has no id. The prefix is the normalization version.
- **`product_ingredients`**: composite primary key `(product_id, position)`. `label` is the name the user confirmed in review. `ingredient_id` is nullable, and null means "No data". The link is stored, not re-derived from names on read, because in review the user can link an unknown name to an ingredient themselves. `ingredient_id` references `ingredients` with **RESTRICT**. There is no unique `(product_id, ingredient_id)`: "Aqua" and "Water" lead to one ingredient, and the composition stays as printed.
- **`routine_items`**: composite primary key `(product_id, time_of_day)`, so a product can be in AM and PM but not twice in one slot. `user_id` is covered by a **composite foreign key** `(user_id, product_id) → products(user_id, id)` with CASCADE, so the database refuses someone else's product in a routine. `products` has a `UNIQUE (user_id, id)` as the target of that key. `time_of_day` is `text` with a CHECK built from the shared constant `TIMES_OF_DAY`, not a Postgres enum.
- **Step order**: `UNIQUE (user_id, time_of_day, position) DEFERRABLE INITIALLY IMMEDIATE`, added in custom migration 0006 because Drizzle cannot express `DEFERRABLE`. Uniqueness is checked at the end of each statement, so swapping two steps is one `UPDATE`.
- **Indexes follow queries**: `(user_id, created_at DESC NULLS FIRST)` serves the shelf list. `(ingredient_id)` serves the RESTRICT check. The routine's primary key and unique constraint serve reading the routine and the cascades. Drizzle relations load a shelf with compositions in one query.
- **`pnpm db:check-shelf-schema`** exercises the constraints and cascades on a local database in a transaction that always rolls back. There are no tests against Postgres in CI yet.

## Alternatives considered

- **Identity integer ids for products**: sequential ids in URLs are guessable and reveal volume.
- **ON DELETE SET NULL for `ingredient_id`**: it would silently turn retinol into "No data", and the routine check would miss a conflict.
- **ON DELETE CASCADE for `ingredient_id`**: it would delete rows from users' compositions.
- **Matching names on read instead of a stored link**: it loses the link the user chose in review.
- **Hashing a sorted list, or ingredient ids**: sorting merges compositions that differ in concentration. A "No data" name has no id, and it gains one when the seed adds that ingredient, which would change the hash.
- **A Postgres enum for `time_of_day`**: enum values are hard to change. A CHECK is replaced by an ordinary migration.
- **Routine owner only through the product**: a unique order per user and slot cannot be declared without `user_id` in the table.
- **A plain UNIQUE with a swap through a temporary value**: three statements, and a temporary value such as 0 or −1 conflicts with `CHECK (position > 0)`.
- **No UNIQUE on step order**: nothing stops two tabs from writing the same position.

## Consequences

- drizzle-kit does not see the `DEFERRABLE` constraint. Changing its columns needs a new hand-written custom migration; `schema.ts` says so next to the table.
- Deleting a product leaves gaps in routine positions. Position is a sort key, not a displayed step number.
- An ingredient used in any product cannot be deleted until those products are dealt with.
- The SQLSTATE for a RESTRICT violation depends on the Postgres version: `23503` (foreign_key_violation) up to 17, `23001` (restrict_violation) from 18. The local database runs 17. Code that detects "still referenced" must accept both. The check script does, and it also reads `pg_constraint` to confirm the rule is RESTRICT, which the error code alone cannot distinguish from NO ACTION.
- The database does not guarantee that a composition is numbered 1…n; the save query (task 16) does.
- Changing name normalization changes hashes. Old hashes simply stop matching.
- drizzle-kit writes `.desc()` as `DESC NULLS LAST`, while `ORDER BY … DESC` means `NULLS FIRST`. Without `.nullsFirst()` the shelf query would sort again after the index scan, as EXPLAIN showed.
