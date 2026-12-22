# 0016: Parsing and matching label ingredients

Status: Accepted · Date: 2026-12-22

## Context

A product's composition arrives as label text: pasted or typed now, read from a photo later. It has to become a list of names in label order, and each name has to be linked to an ingredient or marked "No data". The user reviews and corrects the list before saving. A missed active is a missed conflict (ADR 0006). `product_ingredients.ingredient_id` is stored and not re-derived from names, and `ingredients_hash` depends on how names are normalized (ADR 0015). No product had been saved yet.

## Decision

- **Parsing** (`parseIngredientList`) is one linear pass over the characters with named helpers, not one large regex. "Ingredients:" and "(In)active ingredient(s):" headers are removed and split the text into sections, each parsed on its own. A period at the end of a section is dropped. Names are separated by `,` `;` `•` `·` and the fullwidth and ideographic commas, never by `/`. A comma is part of a number when it follows a digit and the digit groups right after it end in a dash or `%` ("1,2-Hexanediol", "Retinol 0,3%"). Separators inside `( )` and `[ ]` do not split, unless the brackets in the section are unbalanced: then brackets are ignored, so one unclosed `(` cannot swallow the rest of the list. A line break splits names only when the section has no other separator; otherwise it is a wrapped line. Names keep their spelling. Empty names and repeats of the same normalized name are dropped.
- **Normalization** (`normalizeIngredientName`) removes footnote and trademark marks, superscript digits, the fullwidth asterisk and invisible characters, then applies NFKC, then folds every dash into `-`, then trims, collapses spaces and lowercases. The order matters: NFKC would turn "™" into "TM" and "¹" into "1". It changed before the first saved product, so no stored link or hash had to be recomputed and the hash version stays `v1`. The seed's aliases normalize as before. The dash set is defined once and shared with the parser.
- **Matching** (`findIngredient`) tries, in order: (1) the normalized label; (2) the label without percentages; (3a) the name outside bracket groups; (3b) only if 3a found nothing, the content of each group, whole, which must all lead to one ingredient, else "No data". A group counts only after a space: "Poly(Glycolic Acid)" is another substance. In INCI the name outside the brackets names the ingredient, and the brackets add a clarification or the composition, so "Retinol (Squalane)" is retinol and "Parfum (Limonene)" is fragrance. Anything else is "No data".
- **One query** (`matchIngredients`): the lookup names of all labels are fetched with a single `alias IN (…)` join, served by the unique index on `alias`, and the rules run in memory.

## Alternatives considered

- **`split(",")`**: breaks "1,2-Hexanediol", "0,3%" and "Parfum (Limonene, Linalool)" into wrong but plausible names.
- **Exact match only**: "Retinol 0,3%" and "Vitamin C (Ascorbic Acid)" would be "No data", and their conflicts would be missed.
- **Splitting on `/`**: "Dimethicone/Vinyl Dimethicone Crosspolymer" would become dimethicone.
- **Bracket content as an equal candidate to the outside name**: without splitting the content on commas, "Parfum (Limonene)" gives "No data" while "Parfum (Limonene, Linalool)" gives fragrance. With splitting, every fragrance with declared allergens and "Retinol (Squalane)" give "No data", and the retinol is lost.
- **Similarity search (`pg_trgm`) for automatic matching**: similar names are often different substances (tocopherol and tocopheryl acetate), and a wrong link looks like a fact. Similarity suits a "Did you mean …?" suggestion the user confirms, which is a separate feature.
- **Parsing by an LLM**: an API call for a typed field, non-deterministic output, and rules that cannot be pinned by unit tests.

## Consequences

- Parsing limits: "May contain" and "+/-" sections are not treated separately. In mixed text ("Aqua, Glycerin⏎Retinol") lines are joined into one name. The parser works on the raw text, before NFKC, so a fullwidth hyphen (U+FF0D) after a number is not recognized and the name is split in two. The Server Action's Zod schema limits text length and the number of names.
- "Squalane (Retinol)" is matched to squalane, and the routine check does not see the retinol. Such a label is atypical; the user can correct the name in review.
- A later change to normalization must bump the hash version. Stored links are not recomputed.
- The rules are unit-tested against the real seed without a database, including a check that the fetched names are enough to reach the same answer. The SQL itself is not tested in CI until CI has Postgres.
