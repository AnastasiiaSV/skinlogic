# 0005: Ingredient flags are separate from the active class

Status: Accepted · Date: 2026-12-07

## Context

The product card will group ingredients, for example into actives, potential irritants and fragrance. An ingredient has an optional active class and two flags, `is_fragrance` and `is_potential_irritant`.

These overlap in everyday language. Retinol is an active and can irritate skin. Linalool is a fragrance ingredient and a known allergen. If every true statement were stored, one ingredient would appear in several groups, and the UI would need its own priority rules.

## Decision

An ingredient has at most one of the three: an active class, `is_fragrance`, or `is_potential_irritant`.

- **Active class:** retinoids, exfoliating acids, benzoyl peroxide and other actives. Their irritation risk is expressed by the class and by the conflict rules that use it.
- **`is_fragrance`:** fragrance and fragrance allergens, such as Parfum, Limonene and Linalool.
- **`is_potential_irritant`:** other ingredients known to irritate, such as Alcohol Denat. and Sodium Laureth Sulfate.

The seed validation rejects an ingredient that has more than one.

## Alternatives considered

- **Flag everything that can irritate, including actives.** This is closer to the everyday meaning, but it repeats what the class already says and puts strong actives in two groups.
- **One `category` column instead of a class and two flags.** This would make overlap impossible, but conflict rules need to reference a specific class, so the class would be needed anyway.

## Consequences

- These three groups never overlap, so the UI needs no priority rules between them.
- `is_potential_irritant = false` does not mean "does not irritate". Code that needs every irritating ingredient must also look at the active class and `is_fragrance`.
- The rule is enforced by the seed, which is currently the only writer, and not by the database. If ingredients become editable elsewhere, it should become a `CHECK` constraint.
