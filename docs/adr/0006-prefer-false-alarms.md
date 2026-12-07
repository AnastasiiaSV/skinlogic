# 0006: Prefer false alarms over missed conflicts

Status: Accepted · Date: 2026-12-07

## Context

Whether two products conflict depends on how much of an active each one contains. Ingredient lists usually do not say: they give names in order, without concentrations. The same acid can be the main active in one product and a trace pH adjuster in another, and the label looks the same.

The conflict check therefore has to accept one of two errors: warn about a combination that is harmless, or stay silent about one that is not.

## Decision

When it is unclear, prefer the false alarm. An ingredient that is often used as a main active gets an active class, even if it also has a minor technical use.

The exception is an ingredient that is almost always technical. Warning about it would flag so many products that users would stop reading warnings.

| Ingredient | Class | Why |
|---|---|---|
| Lactic Acid | `aha` | Also adjusts pH, but is often the main exfoliating active |
| Citric Acid | none | Chemically an AHA, but mostly a pH adjuster in small amounts |

## Alternatives considered

- **Class every acid by its chemistry.** Consistent, but citric acid is so common that a large share of products would conflict with a retinoid.
- **Give a class only to ingredients that are always active.** Fewer false alarms, but products built around lactic acid would be missed.
- **Estimate the amount from the position in the list.** Useful as a hint, but ingredients below 1% may be listed in any order, and the 1% point is not marked. It could later lower the severity of a finding, but not remove it.
- **Ask the user for the concentration.** Most labels do not state it, so most users could not answer.

## Consequences

- Some warnings will be unnecessary, for example when lactic acid only adjusts pH. Warnings must be worded as information, not as a verdict.
- A peel based on citric acid will be missed.
- Each borderline ingredient needs a decision by a person. Exceptions such as citric acid are explained in a comment in `seed/data/ingredients.ts`.
