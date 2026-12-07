# 0004: Case-insensitive INCI uniqueness with an expression index

Status: Accepted · Date: 2026-12-07

## Context

Each ingredient has one INCI name, and the same ingredient must not be added twice as "Retinol" and "RETINOL". A normal `UNIQUE` constraint compares text exactly and would accept both.

The spelling also matters for display. Names such as "PEG-40 Hydrogenated Castor Oil" or "CI 77891" cannot be restored from lowercase text with a simple rule.

## Decision

Keep the official spelling in `ingredients.inci_name` and put the unique index on an expression:

```sql
CREATE UNIQUE INDEX ingredients_inci_name_lower_unique
  ON ingredients (lower(inci_name));
```

`CHECK (inci_name = btrim(inci_name))` rejects spaces around the name, which would otherwise make a duplicate look different.

## Alternatives considered

- **Store the name in lowercase with a `CHECK`.** An ordinary `UNIQUE` would then be enough, but the official spelling would be lost.
- **Two columns, one for display and one normalized.** Easy to query, but the two values must be kept in sync.
- **The `citext` type.** It compares text without case, but it needs another extension and hides the rule in the column type.

## Consequences

- The database rejects duplicates that differ only in case, and the UI can show the name as stored.
- A query uses this index only if it filters by `lower(inci_name)`. Name matching does not depend on it, because it goes through `ingredient_aliases` ([ADR 0003](0003-unique-ingredient-aliases.md)).
- The index does not catch other differences, such as a double space inside a name. The seed catches those, because it normalizes inner spaces when it compares names.
