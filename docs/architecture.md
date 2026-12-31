# Architecture

SkinLogic reads the ingredient list from a photo of a skincare label, explains each ingredient, and checks the user's morning and evening routine for conflicts. The main rule is that a language model only reads images and writes text, while facts and rules live in PostgreSQL and in plain TypeScript. It is one Next.js 16 application (App Router) with no separate backend service.

**Status:** the database schema, the ingredient seed, the public encyclopedia, sign-up, sign-in, sign-out and protected app pages exist. On `/scan` a user can type or paste an ingredient list, review how each name was matched, edit, add or remove names, and save the result as a product with a name and an optional brand. `/shelf` shows the user's products as cards, newest first, each with its active classes and ingredient counts. A product page groups the composition (actives, hydrating, potential irritants, fragrance, no data, other), and the product can be deleted from it. The routine and its conflict check do not exist yet. Label recognition from a photo is designed but not built.

## Data flow

```mermaid
flowchart LR
  photo[Label photo] --> llm[LLM]
  llm -->|JSON| zod[Zod validation]
  typed[Typed list] --> parse[List parsing in code] --> match
  zod --> match[Name matching in code]
  match --> review[User review]
  review -->|saveProduct| db[(PostgreSQL)]
  files[Seed files] --> seedZod[Zod validation] --> db
  db -->|ingredient_aliases| match

  classDef planned stroke-dasharray: 5 5
  class photo,llm,zod planned
```

Dashed steps are planned.

1. The LLM turns the photo into JSON: the names in label order, each with a proposed INCI name. INCI is the international naming system used on cosmetic labels.
2. Zod checks the shape of the JSON. A response that does not fit the schema goes no further.
3. Code normalizes each name and looks it up in `ingredient_aliases`: the exact name, then the name without percentages, then the name outside brackets, then the content of the brackets. The names of a whole list are fetched in one query. A name without a match is shown as "no data"; nothing is guessed. A typed or pasted list goes through the same matching after a parser splits it into names (ADR 0016).
4. The user reviews the matched list: each name, its group, what it was matched to when the label says something else, and "no data" (ADR 0017). They can edit a name (matched again on its own, without the parser), add or remove one, or go back to the list as text. Then they give the product a name and an optional brand and save it (ADR 0018). The client sends only the name, the brand and the ingredient names. The server matches the names again, computes the composition hash, and writes the product and its ingredients in one transaction, numbered in label order. The client then resets the draft and opens `/shelf`. The photo will not be stored.

Ingredient facts come from versioned files in `seed/data`. The seed script validates all of them before its first query and writes them in one transaction, so it can be run repeatedly.

## Folder structure

Code is grouped by domain, not by technical layer. Unit tests sit next to the code they test.

```
app/               routes and layouts
  (public)/        pages that need no login
  (auth)/          sign-in and sign-up pages, their Server Actions and form
  (app)/           the user's area with the tab bar: shelf (product cards; the product page
                   with the grouped composition and its delete action), routine (a stub);
                   each page and action checks the session
  (focused)/       flows without the tab bar: scan (type a list, review and edit the matches,
                   save the product), its Server Actions; the page and each action check the
                   session
  api/auth/        Better Auth's route handler
  api/session/     GET { signedIn } for the public header
components/        components shared by route groups (ingredient badges, session marker)
  ui/              shadcn/ui components
lib/
  auth/            Better Auth instance and session helpers (server-only); credential schemas,
                   the `next` parameter (imported by proxy.ts) and the client-side session hint
  db/              Drizzle client (server-only), schema, migrations
  env/             environment variables validated with Zod
  ingredients/     name normalization, parsing a pasted list, matching names to ingredients,
                   the composition hash, encyclopedia queries and search
  products/        validating a product to save, saving it with its ingredients in one
                   raw-SQL transaction, the shelf and product page queries, deleting a
                   product (server-only); parsing a product id, composition groups and
                   summary; limits shared with the client
  routine/         the AM/PM constant for now; conflict rules come next
scripts/           local-database tooling: explain-search (search EXPLAIN report),
                   check-shelf-schema (constraint and cascade check), local-database
                   (refuses any non-local DATABASE_URL)
seed/
  data/            active classes, ingredients, ambiguous names
  schema.ts        validation of the seed data
  index.ts         writes the seed to the database
instrumentation.ts checks the environment when the server starts
proxy.ts           redirects to /sign-in from (app) pages when there is no session cookie
```

`lib/db` imports `server-only`, so the build fails if a Client Component imports it, even indirectly.

Per-user data (the shelf, a product, the session) is never cached on the server. Each request runs its query, filtered by the session's user id, and mutations call `refresh()` (ADR 0019).

## Sessions and protected pages

See ADR 0013, ADR 0014 and ADR 0017.

1. **proxy.ts** runs before a `GET` or `HEAD` to `/shelf`, `/scan` or `/routine`. Without a session cookie it answers `307` to `/sign-in?next=<path>`. It only checks that the cookie exists, so it is a shortcut, not the access check.
2. **`requireUser(next)`** on each page reads the session from the database and redirects to `/sign-in?next=<path>` without one. It runs inside `<Suspense>`, so the rest of the page stays prerendered. Every Server Action checks the session itself.
3. **Sign-in and sign-up** carry `next` in a hidden field and redirect there after success. Only paths under the three app pages are accepted; anything else falls back to `/shelf`. A signed-in user who opens either page is sent to `next`.
4. **Sign-out** is a Server Action that deletes the session row and the cookie. The client then loads `/` from scratch, so no signed-in page stays in the DOM or the router cache.
5. **The scan actions** (`matchList`, `matchName`, `saveProduct`) return the code `sessionExpired` instead of redirecting, so what the user typed stays on the page; a link signs them in and brings them back to `/scan` (ADR 0017). `saveProduct` takes the owner from the session only (ADR 0018).
6. **`deleteProduct`** sends a signed-out user to sign in and back to the product. After deleting, or when there was nothing of theirs to delete, it calls `refresh()` and replaces the page with `/shelf` (ADR 0019).
7. **The public header** stays prerendered. A small client component asks `GET /api/session` after hydration and shows the app navigation to signed-in users. The answer only picks the navigation; it grants nothing.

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
    text usage_note "nullable"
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
    text label "the spelling shown to users"
  }
```

- An **active class** is a group such as retinoids or AHA. Most ingredients have none. A class in use cannot be deleted, because its ingredients would silently stop counting as actives.
- An **alias** is any name an ingredient can be matched by, including its INCI and common names. Aliases are deleted together with their ingredient.

Accounts use the tables of Better Auth (ADR 0013):

```mermaid
erDiagram
  users ||--o{ sessions : "signs in with (CASCADE)"
  users ||--o{ accounts : "has a way to sign in (CASCADE)"

  users {
    uuid id PK
    text email UK "stored lowercase"
    text name "part of the email before @"
  }
  sessions {
    uuid id PK
    uuid user_id FK
    text token UK "the value in the session cookie"
    timestamptz expires_at
  }
  accounts {
    uuid id PK
    uuid user_id FK
    text provider_id "credential for email + password"
    text account_id "unique with provider_id"
    text password "hash, nullable"
  }
```

- The password hash lives in `accounts`, one row per way to sign in, so another provider can be added later without changing `users`.
- `verifications` holds short-lived email tokens. It is empty while there is no email verification.

The shelf and the routine (ADR 0015):

```mermaid
erDiagram
  users ||--o{ products : "owns (CASCADE)"
  products ||--o{ product_ingredients : "lists (CASCADE)"
  ingredients |o--o{ product_ingredients : "is identified as (RESTRICT)"
  products ||--o{ routine_items : "is a step in (CASCADE, on user_id + product_id)"

  products {
    uuid id PK
    uuid user_id FK "unique with id"
    text name
    text brand "nullable"
    text ingredients_hash "SHA-256 of the names in label order"
    timestamptz created_at
    timestamptz updated_at
  }
  product_ingredients {
    uuid product_id PK,FK
    smallint position PK "place on the label, from 1"
    text label "the name as the user confirmed it"
    integer ingredient_id FK "nullable: No data"
  }
  routine_items {
    uuid product_id PK,FK
    text time_of_day PK "am or pm"
    uuid user_id FK "the product's owner"
    smallint position "unique per user and time of day"
  }
  ingredients {
    integer id PK
  }
  users {
    uuid id PK
  }
```

- A label name we don't know is still saved, with an empty `ingredient_id`. It is shown as "No data" and skipped by the routine check.
- A routine step stores the user together with the product, and the database checks that the pair exists in `products`. So a routine can only contain the user's own products.
- Two steps of one routine cannot share a position. The database checks this at the end of each statement, so moving a step up or down swaps two positions in one `UPDATE`.
- Deleting a product removes its ingredients and its routine steps, leaving a gap in the step positions. Deleting a user removes all their products the same way. An ingredient used in any product cannot be deleted.

## Decisions

- [0001: Drizzle over Prisma](adr/0001-drizzle-over-prisma.md)
- [0002: LLM for perception and language, code for facts](adr/0002-llm-for-language-code-for-facts.md)
- [0003: Ingredient aliases as a table with a unique name](adr/0003-unique-ingredient-aliases.md)
- [0004: Case-insensitive INCI uniqueness with an expression index](adr/0004-case-insensitive-inci-uniqueness.md)
- [0005: Ingredient flags are separate from the active class](adr/0005-flags-orthogonal-to-active-class.md)
- [0006: Prefer false alarms over missed conflicts](adr/0006-prefer-false-alarms.md)
- [0007: Show finding severity with color, icon and label](adr/0007-finding-severity-color-icon-label.md)
- [0008: next-intl with a constant locale, no locale routing](adr/0008-next-intl-with-a-constant-locale.md)
- [0009: Encyclopedia pages prerendered from the database at build time](adr/0009-static-encyclopedia-pages-from-db.md)
- [0010: Encyclopedia search: the query in the URL, a static shell with the full list](adr/0010-encyclopedia-search-in-the-url.md)
- [0011: Encyclopedia search: trigram index, typo fallback, minimum query length](adr/0011-trigram-search-with-typo-fallback.md)
- [0012: Open Graph images for ingredient pages, prerendered from the database](adr/0012-open-graph-images-prerendered-from-db.md)
- [0013: Better Auth with email and password, database sessions, Server Actions as the only entrance](adr/0013-better-auth-email-password.md)
- [0014: Protected pages, sign-out and navigation in the public header](adr/0014-protected-pages-sign-out-public-nav.md)
- [0015: Shelf and routine schema](adr/0015-shelf-and-routine-schema.md)
- [0016: Parsing and matching label ingredients](adr/0016-parsing-and-matching-label-ingredients.md)
- [0017: Adding a product from a typed list, with a client-side draft](adr/0017-typed-list-and-client-side-draft.md)
- [0018: Saving a product](adr/0018-saving-a-product.md)
- [0019: Product page, deletion and no server cache for per-user data](adr/0019-product-page-deletion-and-per-user-data.md)
