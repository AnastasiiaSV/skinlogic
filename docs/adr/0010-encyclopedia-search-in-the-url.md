# 0010: Encyclopedia search: the query in the URL, a static shell with the full list

Status: Accepted · Date: 2026-12-10 · Search mechanics (LIKE via Drizzle) supplemented by [0011](0011-trigram-search-with-typo-fallback.md)

## Context

`/ingredients` lists every ingredient and was fully static (`○`). It now needs search by any name an ingredient appears under (INCI, common name, other spellings stored in `ingredient_aliases`). A search result should have a shareable URL and work with back/forward. The list is the hub that links to every encyclopedia page, so it should stay fast and readable without JavaScript.

With Cache Components, reading `searchParams` or `useSearchParams` outside `<Suspense>` makes the whole route render per request. Content inside a boundary is streamed after the static shell, and an inline script reveals it: a client without JavaScript keeps seeing the fallback.

## Decision

- **The query lives in `?q=`.** No client state holds results and nothing fetches in an effect. The server reads `searchParams`, parses it with Zod (trimmed, at most 100 characters; missing, repeated or too long means "no query") and renders the list.
- **Partial prerendering with two boundaries.** The static shell holds the heading, the intro, an empty search field and the full list (a cached query). One boundary holds the search field, which reads `useSearchParams`. The other holds the results, which read `searchParams`. Both are rendered per request and replace their fallbacks.
- **The results fallback is the full list, not a skeleton.** Every ingredient link stays in the static HTML for clients that never run the streaming script.
- **Search as you type, with a GET form underneath.** The field is a `<form role="search" action="/ingredients">`. Without JavaScript, Enter loads `?q=…`. With JavaScript, typing is debounced (300 ms) into `router.replace(…, { scroll: false })` inside `startTransition`, and Enter searches immediately. `replace` keeps one history entry per search session instead of one per letter.
- **Stale results stay visible while a search is in flight.** The results boundary has no `key`, so React keeps the old content during the transition instead of showing the fallback. The form sets `data-pending`, and the results are dimmed with CSS `:has()`. No context or global store is involved.
- **Search is not cached.** `searchIngredients` runs a Drizzle query: aliases joined to ingredients, `alias LIKE '%…%'` with `%`, `_` and `\` escaped. Aliases are stored normalized, so the query is normalized the same way and `LIKE` is enough. Ranking (exact alias, then prefix, then substring, ties by name, at most 50) is a pure TypeScript function with unit tests. An empty query returns the cached full list.

## Alternatives considered

- **Skeleton fallback.** The first plan. Without JavaScript the page showed only the skeleton, with or without a query, and the full list left the static HTML.
- **Fully request-time page (`instant = false`) or a separate blocking route for the GET form.** Search would also work without JavaScript, but the page would lose the static shell, or a route like `/ingredients/search` would shadow a possible ingredient slug.
- **Filter on the client.** Instant, but every alias of every ingredient would ship to the browser, and fuzzy matching with `pg_trgm` is planned in the database.
- **Cache search results with `'use cache'`.** The cache key would be arbitrary user input, which means unbounded entries. One query over a few hundred aliases is cheap.
- **`router.push` per search.** Every debounced query would become a history entry.

## Consequences

- **Without JavaScript, the list is complete and browsable, but search does not filter.** After Enter the URL has `?q=`, but the page still shows the full list and an empty field.
- **A direct visit to a `?q=` URL briefly shows the full list** until the streamed results replace it. Searches made on the page are transitions and are not affected.
- **`/ingredients` without a query sends the list twice** (once in the shell, once streamed). With 40 ingredients: 203 KB raw and 17.7 KB gzipped, against 68 KB raw for the static page. This grows with the dataset.
- **Every search queries the database.** The query must stay fast as aliases grow; the next step measures it with `EXPLAIN ANALYZE` and adds a `pg_trgm` index. Public search will also need rate limiting.
- **Results are capped at 50**, and the status line counts the results shown, not every match.
- **The search field keeps its own text and syncs with the URL.** It adopts `?q=` only when the URL changes to something the field did not request (back/forward, the header link, "Show all"), so a slow response cannot overwrite what the user is typing.
