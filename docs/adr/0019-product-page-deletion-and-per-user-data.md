# 0019: Product page, deletion and no server cache for per-user data

Status: Accepted · Date: 2026-12-31

## Context

`/shelf` lists the user's products as cards, and `/shelf/[id]` shows one product with its composition and a delete button. Both read per-user data after a session check on every request. With Cache Components, Next.js offers `'use cache'`, a server cache shared across requests, and `'use cache: private'`. The product id comes from the URL, so it can be malformed, missing or someone else's. Deleting is a Server Action, which is a public endpoint. The app navigation in the shared layout reads the path with `usePathname()`, and `/shelf/[id]` is the first route under that layout whose path is unknown at build time.

## Decision

- **Per-user data is not cached on the server.** There is no `'use cache'` or `'use cache: private'` for the shelf, the product page or the session, and mutations call `refresh()`. The reasons:
  - The shelf is one query, served by `products_user_id_created_at_idx`. On the five-row local table Postgres picks a seq scan; with `enable_seqscan = off` the plan is an index scan with no sort step.
  - The session is read from the database on every request anyway.
  - `'use cache'` keyed by user id would keep personal data in a server cache and would need invalidating after every mutation.
  - `'use cache: private'` keeps no result on the server across requests in production, so it would add a concept without saving a query.

  The AI analysis will be cached later: its key is the composition, not the user.
- **React `cache()` deduplicates `getProduct` within one render**, so the page and `generateMetadata` (the title is the product name) share one query.
- **The owner check is in the WHERE.** The product query and the delete both filter on `id AND user_id`. `parseProductId` (a Zod uuid) rejects a malformed id before any query; Postgres would raise an error (22P02) rather than return no rows. A malformed, a missing and someone else's id all call `notFound()` and look the same.
- **The not-found response is a 200 with `noindex`.** Params and the session are read inside `<Suspense>`, so the static shell is already sent when `notFound()` runs, and Next adds `<meta name="robots" content="noindex">`. This is accepted because the page is behind sign-in.
- **Composition groups** come from a pure function over the encyclopedia's `ingredientGroup()`: actives, hydrating (a humectant with no other group), potential irritants, fragrance, no data, other. Each row lands in exactly one group, in label order. The shelf card and the page share `summarizeComposition` for their counts.
- **Each nav link renders inside `<Suspense>`.** The fallback is the same link without the active state. Calling `usePathname()` outside `<Suspense>` on a dynamic route without `generateStaticParams` fails the build.
- **Deleting calls `refresh()`, then `redirect("/shelf", RedirectType.replace)`.**
  - `refresh()` alone would re-render the current page as "Product not found". It is still needed because it drops the pages the router keeps for back and forward navigation.
  - `replace` keeps the deleted product out of the history.
  - Unlike `saveProduct` (ADR 0018), there is no client draft to reset first.
  - Zero rows deleted, because the product is already gone or belongs to someone else, redirects the same way.
  - On the client, `unstable_rethrow` hands the redirect, which arrives as a rejected promise, to the router. Any other rejection shows an error in the dialog. A retry is safe.
- **Short confirmations (`alert-dialog`) are centered at every width**, an exception to the bottom sheet on phones: two buttons and one sentence need no sheet.

## Alternatives considered

- **`'use cache'` with a per-user `cacheTag` and `updateTag()`:** this stores personal data on the server and adds invalidation to every mutation. It would save one indexed query.
- **`export const instant = false` instead of `<Suspense>` around the nav:** a blocking route would return a real 404 status, but it drops the static shell and the loading skeleton.
- **A SELECT before the DELETE:** a second round trip and a window between the check and the write.
- **403 for someone else's product:** it reveals that the id exists.
- **Returning a result and navigating on the client:** an extra request. The action's redirect response already carries the shelf.

## Consequences

- Every visit to the shelf or a product page runs its query.
- A product page that is not found answers 200, not 404.
- On `/shelf/[id]` the active tab appears with the streamed content, not in the static shell.
- `Button` sets `aria-disabled:pointer-events-none`, so a click on a `focusableWhenDisabled` button falls through to whatever is behind it. The delete button overrides this; the save button on `/scan` does not yet.
- Revisit the caching decision if measurements show the shelf query is slow.
