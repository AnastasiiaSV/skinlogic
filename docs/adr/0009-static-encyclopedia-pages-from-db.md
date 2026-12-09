# 0009: Encyclopedia pages prerendered from the database at build time

Status: Accepted · Date: 2026-12-09

## Context

The ingredient encyclopedia (`/ingredients/[slug]`) is public and should load fast and be indexable. Its data lives in Postgres and changes only through the seed, which runs before a deploy. The app uses Cache Components with Partial Prefetching. With Cache Components, `dynamicParams` is not available: a slug that was not prerendered is always rendered on request. A request-time `notFound()` then runs after the shell has been sent and answers with `200` plus a `noindex` tag, not with `404`.

## Decision

- **Prerender every ingredient at build time.** `generateStaticParams` reads all slugs from the database. An empty list fails the build (a Cache Components rule), and no placeholder param is used: an unseeded database should not ship an empty encyclopedia.
- **Queries are cached functions** in `lib/ingredients/queries.ts`: `'use cache'` with `cacheLife('max')` and tags (`ingredients`, `ingredient:<slug>`, `active-class:<id>`). One relational query loads an ingredient with its class and aliases. Class members are cached per class, so all pages of a class share one entry. Nothing calls `revalidateTag` yet; the tags are there for when data can change without a deploy.
- **`ensureStatic = 'navigation'` on the page.** The build fails if the page reads request data or uncached data. For a slug that was not prerendered, Next.js generates the page before responding, so `notFound()` returns a real `404`.
- **Slugs are validated before any query** with the same pattern the seed uses. An invalid slug gets a `404` without touching the database.

`next build` lists each ingredient path as `○ (Static)`; the `[slug]` pattern itself is `◐`, the shell for slugs that were not prerendered. With Postgres stopped, prerendered pages still return `200`.

## Alternatives considered

- **Render on request with cached queries (no `generateStaticParams`).** No database needed at build time, but the first visit to each page hits the database, and `params` must be read inside `<Suspense>`.
- **Default `ensureStatic` (none).** Same prerendering, but unknown slugs answer `200` with `noindex`. Crawlers and monitoring that rely on status codes would see a soft 404.
- **Check slugs in `proxy.ts`.** Gives a `404` before rendering, but the proxy would need the slug list or a database query on every request, which the Next.js docs advise against.
- **`cacheLife` with a short lifetime plus `revalidateTag` from the seed.** Lets data change without a deploy. Not needed while the seed runs only before a build.

## Consequences

- **`next build` needs a migrated and seeded database:** Docker locally, a Postgres service in CI, Neon on Vercel.
- **A valid but unknown slug costs one database query and one ISR cache entry**, a cached `404` that is kept for the `max` lifetime. Anyone can create such entries by requesting random valid slugs. To be addressed later with rate limiting or a slug check in the proxy.
- **An unknown slug still needs the database at request time.** If the database is down, it gets a `500`; prerendered pages are not affected.
- **`cacheLife('max')` revalidates after 30 days.** In production a page re-reads the database in the background at most once a month.
- **A request-time 404 is served as an error shell.** Its HTML has no server-rendered markup; the not-found UI, header and footer arrive in the RSC payload and render on the client. Users with JavaScript see the full page; the status is `404` and the page has `noindex`.
