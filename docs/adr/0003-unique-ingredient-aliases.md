# 0003: Ingredient aliases as a table with a unique name

Status: Accepted · Date: 2026-12-07

## Context

Labels use different names for the same ingredient: "Aqua", "Water" and "Eau" are one substance. Each name has to lead to one ingredient, because its active class decides which conflicts are reported. If a name could lead to two ingredients, the result would depend on which row was found first.

Some everyday names are ambiguous by nature. "Vitamin E" can mean tocopherol or tocopheryl acetate.

## Decision

Store names in a table, `ingredient_aliases`, with `UNIQUE (alias)`.

- A `CHECK` constraint allows only lowercase, trimmed aliases. Without it, "Retinol" and "retinol" would count as different names.
- The seed adds the INCI name and the common name as aliases, so matching and search use one table.
- Ambiguous names are listed in `seed/data/ambiguous-names.ts` and cannot be aliases. A unique constraint is not enough here: it would accept "vitamin e" as long as only one ingredient claimed it.
- The seed checks all of this before writing and names both ingredients in a collision.

## Alternatives considered

- **A `text[]` column on `ingredients`.** One table fewer and no join, but PostgreSQL cannot enforce uniqueness across arrays in different rows. A trigram index cannot be created directly on an array either.
- **Validation in the seed only.** Simpler, but any other way of writing to the database could break the rule.
- **Several ingredients per alias, with the user choosing.** This would handle "vitamin e", but it adds a step to every scan for a small number of names.

## Consequences

- A name match is never ambiguous, whatever code writes to the table.
- A trigram search index can be added to an ordinary text column.
- A label that says only "Vitamin E" gives "no data", even though a person could make a good guess.
- The list of ambiguous names is maintained by hand. The database does not know about it.
- The seed deletes and re-creates aliases on each run, so alias ids are not stable and must not be referenced.
