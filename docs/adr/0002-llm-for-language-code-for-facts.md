# 0002: LLM for perception and language, code for facts

Status: Accepted · Date: 2026-12-07

## Context

SkinLogic has to read ingredient lists from photos, tell users which of their products conflict, and explain why. A language model could do all three in one prompt. But models can state false facts with confidence, and the same question can get different answers. A wrong answer about a routine is hard for the user to notice, and it cannot be covered by ordinary unit tests.

## Decision

Split the work by what each part is good at.

- **The LLM** reads the photo, proposes a standard INCI name for each ingredient, and explains findings in plain language.
- **The database** stores the facts: ingredients, their active classes, and later the conflict rules.
- **TypeScript** matches names to the database and finds conflicts with pure functions.

The model receives findings that are already computed, and its prompt limits it to explaining them. A name that is not in the database is shown as "no data". The user reviews the recognized list before it is saved.

## Alternatives considered

- **Let the LLM detect conflicts.** This needs the least code and covers any ingredient, but results are not repeatable and cannot be traced to a rule.
- **Give the LLM the database facts and let it decide.** This reduces invented facts, but the decision itself is still not deterministic.
- **No LLM, only OCR.** Text recognition alone does not cope well with curved packaging, mixed languages and spelling variants, and it cannot write explanations.

## Consequences

- Conflict detection can be unit-tested without calling a model, and every finding points to a rule.
- The model or the prompt can be changed without changing which conflicts are found.
- Coverage is limited to the ingredients and rules in the database, which have to be curated and checked by hand.
- Recognition can still be wrong. Schema validation checks the shape of a response, not whether it is true, so the user's review is a required step.

The seed data and the name normalization exist. Recognition, conflict rules and explanations are not implemented yet.
