# Architecture

SkinLogic reads the ingredient list from a photo of a skincare label, explains each ingredient, and checks the user's morning and evening routine for conflicts. The main rule is that a language model only reads images and writes text, while facts and rules live in PostgreSQL and in plain TypeScript. It is one Next.js 16 application (App Router) with no separate backend service.

**Status:** the database schema, the ingredient seed and its validation exist. Label recognition, matching and the routine check are designed but not built yet.

## Data flow

```mermaid
flowchart LR
  photo[Label photo] --> llm[LLM]
  llm -->|JSON| zod[Zod validation]
  zod --> match[Name matching in code]
  match --> review[User review]
  review --> db[(PostgreSQL)]
  files[Seed files] --> seedZod[Zod validation] --> db
  db -->|ingredient_aliases| match

  classDef planned stroke-dasharray: 5 5
  class photo,llm,zod,match,review planned
```

Dashed steps are planned.

1. The LLM turns the photo into JSON: the names in label order, each with a proposed INCI name. INCI is the international naming system used on cosmetic labels.
2. Zod checks the shape of the JSON. A response that does not fit the schema goes no further.
3. Code normalizes each name and looks it up in `ingredient_aliases`. A name without a match is shown as "no data"; nothing is guessed.
4. The user corrects the list before it is saved. The photo is not stored.

Ingredient facts come from versioned files in `seed/data`. The seed script validates all of them before its first query and writes them in one transaction, so it can be run repeatedly.

## Folder structure

Code is grouped by domain, not by technical layer. Unit tests sit next to the code they test.

```
app/               routes and layouts
  (public)/        pages that need no login
  (app)/           the user's area: shelf, scan, routine (stubs, no login check yet)
components/ui/     shadcn/ui components
lib/
  db/              Drizzle client (server-only), schema, migrations
  env/             environment variables validated with Zod
  ingredients/     ingredient functions and name normalization
seed/
  data/            active classes, ingredients, ambiguous names
  schema.ts        validation of the seed data
  index.ts         writes the seed to the database
instrumentation.ts checks the environment when the server starts
```

`lib/db` imports `server-only`, so the build fails if a Client Component imports it, even indirectly.

## Data model

```mermaid
erDiagram
  active_classes |o--o{ ingredients : "groups (RESTRICT)"
  ingredients ||--o{ ingredient_aliases : "is matched by (CASCADE)"

  active_classes {
    integer id PK
    text slug UK
    text name
    text description "nullable"
  }
  ingredients {
    integer id PK
    text slug UK
    text inci_name "unique on lower(inci_name)"
    text common_name "nullable"
    text description
    text[] functions
    integer active_class_id FK "nullable"
    boolean is_fragrance
    boolean is_potential_irritant
    text cosing_ref "nullable"
    timestamptz created_at
    timestamptz updated_at
  }
  ingredient_aliases {
    integer id PK
    integer ingredient_id FK
    text alias UK "lowercase, trimmed"
  }
```

- An **active class** is a group such as retinoids or AHA. Most ingredients have none. A class in use cannot be deleted, because its ingredients would silently stop counting as actives.
- An **alias** is any name an ingredient can be matched by, including its INCI and common names. Aliases are deleted together with their ingredient.

## Decisions

- [0001: Drizzle over Prisma](adr/0001-drizzle-over-prisma.md)
- [0002: LLM for perception and language, code for facts](adr/0002-llm-for-language-code-for-facts.md)
- [0003: Ingredient aliases as a table with a unique name](adr/0003-unique-ingredient-aliases.md)
- [0004: Case-insensitive INCI uniqueness with an expression index](adr/0004-case-insensitive-inci-uniqueness.md)
- [0005: Ingredient flags are separate from the active class](adr/0005-flags-orthogonal-to-active-class.md)
- [0006: Prefer false alarms over missed conflicts](adr/0006-prefer-false-alarms.md)
- [0007: Show finding severity with color, icon and label](adr/0007-finding-severity-color-icon-label.md)
