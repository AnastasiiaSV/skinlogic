# 0007: Show finding severity with color, icon and label

Status: Accepted · Date: 2026-12-09

## Context

The routine check will produce findings of different weight: some combinations are better avoided, others only need care. Users should see the difference at a glance, mostly on a phone.

Color alone is not enough. Many people cannot reliably tell red from green or amber, and screen readers do not announce color. Color also carries meaning of its own: green reads as "safe", which the check cannot promise, because it does not know concentrations ([0006](0006-prefer-false-alarms.md)) and the database does not cover every ingredient.

## Decision

A finding has one of three severities. Each is always shown with a color, an icon and a visible text label.

| Severity | Label | Icon | Color |
|---|---|---|---|
| `avoid` | Avoid together | octagon with a cross | red |
| `warning` | Caution | triangle | amber |
| `info` | Note | circled "i" | blue |

Findings are listed in this order, and summaries use words: "1 to avoid, 1 caution".

**"No data" is not a severity.** A severity is the result of a rule. "No data" means that the ingredient is not in the database, so no rule could run. Placed on the same scale, it would look either like a mild problem or like a pass, and both would be guesses. It has its own look: grey, a dashed border and a question mark icon.

**Green is not a severity either.** It is the brand color and marks the "No conflicts found" state, which says what the check found, not that a routine is safe.

## Alternatives considered

- **Color only.** The most compact, but it excludes users who cannot see the difference, and the meaning of each color has to be learned.
- **Color and icon, without a label.** Saves space, but a triangle and an octagon do not explain themselves.
- **Traffic light, with green for safe.** Familiar, but it turns "no rule matched" into a promise of safety.
- **One overall score per product or routine.** Quick to compare, but it hides the reason, and the weights behind the number would be invented.
- **"No data" as the lowest severity.** One scale is simpler to build, but it mixes what is known with what is not.

## Consequences

- Severity does not depend on color vision and is available to screen readers as text.
- Labels take space on a phone, so lists of findings are longer.
- There is no single number for comparing two products.
- Ingredients without data need their own place in the UI and cannot be sorted together with findings.
- The colors are separate tokens in `app/globals.css`. The red for delete buttons is a different token, so one can change without the other.
