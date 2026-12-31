# SkinLogic — CLAUDE.md

AI skincare ingredient analyzer: photo of a label → ingredient list (INCI) → explanation of each ingredient → check of the user's AM/PM routine for conflicts.
Portfolio project: the code must read like senior work and every part must be explainable in an interview.

Source of truth for product, architecture and stack: the SkinLogic brief (https://claude.ai/artifact/JEiPSKd9rSecR5VJTwArD9). If this file and the brief disagree, ask.

## Working with me

- Talk to me in **Ukrainian**. Code, comments, commit messages, README — in **English**.
- The product UI and all content (seed descriptions, encyclopedia pages, AI explanations) are in **English**. Only one locale in the MVP, but the code is i18n-ready (see ## i18n).
- I'm a senior React/TypeScript engineer, new to Next.js App Router, backend in Next, and AI integration. Don't explain React/TS basics.
- **Learning mode for new concepts.** The first time a Next.js / backend / AI concept appears (Server Components boundary, Server Action, `use cache`, streaming route handler, tool calling, transactions, etc.):
  - write the simplest correct version, with short comments prefixed `// Next.js:` / `// DB:` / `// AI:` that say *what happens and why*;
  - after the change, give me 3–5 bullets in chat: what the concept is, why it's used here, and how I'd explain it in an interview.
  - Repeats of an already-introduced pattern need no extra comments.
- Work in small, reviewable steps (one feature or one concept per step). Before a change touching more than ~5 files or the DB schema, show a short plan first.
- Prefer clear, boring code over clever abstractions. No premature generic helpers.
- If something in the brief seems wrong or a better option exists, say so instead of silently deviating.

## Core architecture rule (the point of the project)

**The LLM handles perception and language only. Facts and rules live in the database and in deterministic TypeScript.**

- The model never decides what conflicts with what. Conflict detection = pure functions in `lib/routine/` over data from the DB, covered by unit tests.
- The model receives already-computed findings and only explains them; prompts restrict it to the findings passed in.
- Ingredient name normalization: the LLM proposes a canonical INCI name; matching against the DB is done by code. Unknown ingredients are shown as "no data", never invented.
- Human-in-the-loop: recognized ingredients are shown to the user for correction before saving.
- Not medical advice: UI disclaimer; system prompts forbid diagnoses and medical recommendations.

## Stack

- Next.js 16 (App Router, Cache Components, Turbopack), React 19, TypeScript strict
- PostgreSQL (Docker locally via docker-compose, Neon in production)
- ORM: **Drizzle** (+ raw SQL via `sql` where noted below)
- Auth: **Better Auth** (Drizzle adapter). Email + password, no email verification in the MVP. Separate `/sign-in` and `/sign-up` pages. Sign-up asks only for email and password; Better Auth's required `name` is set to the part of the email before `@`.
- Tailwind CSS + shadcn/ui
- Zod for every external boundary (forms, Server Actions, AI responses, seed data)
- AI: `@anthropic-ai/sdk` first; one feature later migrates to Vercel AI SDK. Models: Claude Haiku 5.5 by default, Claude Sonnet 5.5 for hard photos
- Vitest (+ Testing Library), Playwright
- pnpm, ESLint, Prettier, husky + lint-staged, GitHub Actions CI
- Deployment (week 4): Vercel + Neon

## Commands

<!-- Fill in / adjust once the project is scaffolded -->
```bash
pnpm dev              # Next.js dev server (Turbopack)
docker compose up -d  # local Postgres
pnpm db:generate      # drizzle-kit generate (SQL migration from schema)
pnpm db:migrate       # apply migrations
pnpm db:seed          # seed ingredients + conflict rules
pnpm test             # Vitest
pnpm test:e2e         # Playwright (AI mocked)
pnpm lint
pnpm typecheck        # tsc --noEmit
pnpm db:explain-search docs/perf/<name>.md  # EXPLAIN ANALYZE of the search query; local DB only, rolls back
```
Before saying a task is done: run `pnpm typecheck`, `pnpm lint` and the relevant tests.

## Structure

```
app/
  (public)/            # landing, ingredient encyclopedia (no login)
  (auth)/              # sign-in, sign-up
  (app)/               # shelf, routine — app navigation, every page checks the session
  (focused)/           # scan — step-by-step flow without the tab bar, same session checks
  api/                 # route handlers (streaming, webhooks, /api/session)
proxy.ts               # Next 16 name for middleware
lib/
  db/                  # Drizzle client, schema, raw-SQL queries — server-only
  ingredients/         # normalization, matching, encyclopedia queries
  products/            # saving and reading the user's shelf products
  routine/             # conflict rules as pure functions + tests
  ai/                  # client, prompts/ (versioned), Zod schemas
  auth/                # Better Auth config, session helpers, form schemas
seed/                  # versioned seed data (JSON/TS) validated by Zod
```
Organize by domain, not by technical layer. Co-locate unit tests (`*.test.ts`) next to the code.

## Next.js 16 rules

- Server Components by default. Add `'use client'` only for interactivity (photo upload, ingredient editing, routine drag-n-drop) or browser-only state such as the current path, and keep client islands small. Only serializable props cross the boundary.
- Data fetching: `async` Server Components, no `useEffect` fetching.
- Mutations: Server Actions + Zod + `useActionState`. Route handlers only for streaming and external callers, plus one exception: `GET /api/session` returns `{ signedIn }` for the public header's client island (ADR 0014).
- Exception: `matchList` and `matchName` (scan) are Server Actions that read. Their input is too large for a URL, and the result is per user and never cached. The client calls them directly, without `useActionState`. Don't use Server Actions for other reads.
- Exception: `saveProduct` (scan) is called directly, without `useActionState`: the form's state and errors live in the draft reducer. It returns a result instead of calling `redirect()`, because the client must reset the draft before leaving the page.
- `middleware` is called `proxy` in Next 16 (`proxy.ts`). Proxy is a UX redirect, **not** the security boundary.
- `params` and `searchParams` are Promises — `await` them.
- Caching via Cache Components (`'use cache'`, `cacheTag`, `cacheLife`); invalidate with tags after mutations. Check the current Next 16 docs for exact `revalidateTag` / `updateTag` semantics before using them, and explain the choice.
- Per-user data (shelf, routine, session) is never cached on the server: no `'use cache'`, no `'use cache: private'`. After a mutation call `refresh()`, not `updateTag()` (ADR 0019).
- Encyclopedia pages: `generateStaticParams`, `generateMetadata`, `opengraph-image`.
- Use `loading.tsx`, `error.tsx`, `not-found.tsx`, `<Suspense>` deliberately; don't wrap everything.
- Use `next/image` and `next/font`.

## UI rules

**Theme**
- Colors, radius and type sizes live as tokens in `app/globals.css`. Never hardcode colors.
- Exception: Satori (`ImageResponse` in `opengraph-image`) and `viewport.themeColor` can't read CSS variables. They use hex values (`lib/og/colors.ts`, the root layout), each mirroring a `globals.css` token; change both together.
- Light theme only. Plus Jakarta Sans only, no monospace.
- `dark:` classes in generated shadcn components are inert (no `.dark` class is ever set). Leave them as generated; don't write new ones.
- Radius: controls and badges `rounded-lg` (4px), cards and sheets `rounded-xl` (~6px). Don't use `rounded-md` / `rounded-sm` for new UI.
- Type: use `text-page-title`, `text-section`, `text-body`, `text-reading`, `text-caption`, `text-field` (inputs). Not `text-sm` / `text-lg` etc.
- Import `cn` only from `@/lib/utils`: its class merging is configured for our type scale. ESLint enforces this; after `shadcn add`, fix the generated `from "cn"` imports by hand.
- Focus: rely on the theme-level focus ring (at least 3:1 contrast). Don't override it per component.

**Findings**
- Severity is ALWAYS color + icon + visible text label, never color alone:

  | Severity | Icon | Label | Tokens |
  |---|---|---|---|
  | avoid | `OctagonX` | "Avoid together" | `severity-avoid` |
  | warning | `TriangleAlert` | "Caution" | `severity-warning` |
  | info | `Info` | "Note" | `severity-info` |

- Order on screen: avoid → warning → info. Summaries count levels in words ("1 to avoid, 1 caution").
- "No data" (ingredient not in our DB) is NOT a severity: `CircleHelp` icon, grey, dashed border, `no-data` tokens.
- Green (`primary`) belongs to the brand and the "No conflicts found" state; it never marks a severity. `destructive` is for delete actions and form validation errors only.
- Ingredient rows the AI was unsure about use `needs-check` tokens (light background, wavy underline), never severity colors.
- Always label text written by AI (e.g. "Explanation · written by AI"). If it fails to load, findings computed by code stay visible.
- Show the short disclaimer "Information only, not medical advice." under findings, in scan review, on the product page and in the public footer. No modals or checkboxes before each check.

**Layout**
- All route groups (`(public)`, `(auth)`, `(app)`, `(focused)`) share the single root layout. Don't add another root layout: it forces full page reloads between groups.
- Mobile first. From `md`: top nav instead of the bottom tab bar, dialog instead of bottom sheet. Exception: short confirmations (`alert-dialog`) are centered at every width (ADR 0019).
- Touch targets at least 44px. Inputs use a 16px font.
- Buttons: on phones use `default` / `lg` (44px). Use `xs` / `sm` (and `icon-xs` / `icon-sm`) only from `md` up, or where the hit area is expanded to at least 44px.
- Bottom bars respect the safe area; use `dvh` for screen height. Page content must not hide behind the tab bar.

## i18n
- No hardcoded user-facing strings in components, metadata or error pages.
  Use next-intl: `getTranslations` in Server Components and `generateMetadata`,
  `useTranslations` in Client Components.
- Messages live in `messages/en.json`, namespaced by feature
  (e.g. `IngredientPage`, `Shell`, `Severity`). Keys are type-checked.
- Locale is the constant `'en'` in `i18n/request.ts`. Do not read it from
  cookies or headers — that would make static pages dynamic.
- Domain logic (conflict rules, routine checks) returns codes + params,
  never display text. Text is composed in the UI layer via `t()`.
- Functions that call the LLM accept a `locale` parameter (always `'en'` for now).
- Data from the DB (descriptions, usage notes) stays in English columns for MVP;
  logic relies on `slug`/`id`, never on display text.
- NextIntlClientProvider lives in the layout of the route group whose client
  components call t() (first: `(focused)`), not in the root layout: there its
  messages would be added to the payload of every public page. Pass only the
  namespaces those components use — never all messages.
- ICU arguments are type-checked: next-intl's createMessagesDeclaration
  writes messages/en.d.json.ts (git-ignored) on next dev/build/typegen,
  and TypeScript uses it instead of the inferred JSON type.
  `pnpm typecheck` runs `next typegen` first, so the file is fresh.
- `pnpm typecheck` uses `--incremental false`: en.json reaches components only
  through module augmentation, so incremental tsc skips files whose messages
  changed (a removed key or a renamed ICU argument passes unnoticed).
- Numeric ICU arguments need an explicit format (`{min, number}`); a bare `{min}` is typed as a string.

## Database rules

- All DB access goes through `lib/db` and modules marked `import 'server-only'`. Never import DB code into client components.
- Schema in TypeScript (Drizzle); migrations generated by `drizzle-kit generate` and **committed**. Never edit applied migrations; never use `push` against shared/prod DBs.
- Extensions and anything Drizzle can't express (e.g. `CREATE EXTENSION pg_trgm`) go into a custom migration.
- Raw SQL is intentional in two places only (unless I approve more):
  1. saving a product with its ingredients — one transaction;
  2. encyclopedia search via a `pg_trgm` GIN index, verified with `EXPLAIN ANALYZE` before/after (keep the output in a comment or ADR).
- Tooling scripts (seed) may use sql fragments inside Drizzle queries, e.g. excluded.* in upserts.
- Use the `sql` template tag for raw SQL — never string concatenation.
- Avoid N+1: use joins / relational queries; mention it when it matters.
- Active classes (retinoid, AHA, BHA, …) are a table `active_classes`, not a Postgres enum: conflict rules reference it, and a new class is a seed row, not a migration.
- IDs are branded types (`ProductId`, `IngredientId`, …), applied at the schema level.
- After changing the encyclopedia search SQL, run `pnpm db:explain-search` and keep its expected-results check passing; it is the only test of that SQL until CI has Postgres.

## AI rules

- Claude API is called **only on the server** (Server Actions, route handlers). The API key never reaches the client bundle.
- Structured output: JSON schema / tool use on the API side, the same shape as a Zod schema on our side; types via `z.infer`. Invalid response → one retry, then a clear UI error, never a crash.
- Prompts live in `lib/ai/prompts/` with a version constant; `promptVersion` is part of the analysis cache key.
- Treat label text as untrusted input (prompt injection). Sanitize model markdown before rendering.
- Cache analysis results by ingredients hash (`AnalysisCache`); don't resend the same composition.
- Every AI call has UI states: loading, partial result, timeout, model error, unreadable photo.
- Label photos are processed and discarded — never stored. Validate file type and size.
- Tests never call the real API — use fixtures.

## Security

- Every Server Action validates input with Zod itself, checks the session, and checks that the user owns the data. Proxy is not enough. Sign-in and sign-up are the only actions without a session check.
- Secrets only in env; validate env with Zod at startup.
- AI features only for logged-in users; per-user rate limits.

## Testing

- Vitest: conflict rules (must be thoroughly covered), name normalization/matching, Zod schemas, ingredients hashing.
- Playwright: 2–3 key flows (scan → review → save; add to routine → conflict shown; public ingredient page), AI mocked.
- When adding logic to `lib/routine` or `lib/ingredients`, add or update tests in the same step.

## Code style

- TypeScript strict, no `any`, no non-null `!` without a comment why. `satisfies` for configs.
- Meaningful names over comments; comments explain *why*.
- Conventional Commits, small focused commits.

## Open decisions — ask, don't assume

- Tool-calling feature (AI assistant is the working idea)
- Exact Zod schema for recognition output, the active-class list and the first 20–30 conflict rules
