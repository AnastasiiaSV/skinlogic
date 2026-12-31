# 0018: Saving a product

Status: Accepted · Date: 2026-12-31

## Context

On `/scan` the user reviews an ingredient list and corrects it (ADR 0017). The next step is to save it as a product on the user's shelf: a row in `products` and one row per name in `product_ingredients`, numbered in label order (ADR 0015). The schema doesn't guarantee that numbering. A Server Action is a public endpoint, so anything the client sends is untrusted. The draft lives in client state. With Cache Components, Next.js hides `/scan` instead of unmounting it, so the draft is still there after the user leaves the page. A write can't be cancelled the way the matching requests are: the server finishes it whether or not the client is still waiting.

## Decision

- **The client sends only the product name, the brand and the ingredient names.** `saveProduct(input: unknown)` reads just these three fields. The owner comes from the session. The server matches the names to ingredients and computes `ingredients_hash` itself. A user id, ingredient ids or a hash in the input are ignored. Names are validated as in review: tidied whitespace, 1 to 150 names, no names that normalize alike. Over-long text is rejected, never cut.
- **Matching and hashing run before the transaction**, so the transaction holds a connection only for the writes. Inside `db.transaction` there are two raw-SQL INSERTs. The first one inserts the product and returns its id, which Zod checks. The second one inserts the whole composition in one statement: `INSERT … SELECT … FROM unnest($labels::text[], $ids::integer[]) WITH ORDINALITY`. The arrays are passed with `sql.param()`, and the ordinality gives positions 1…n.
- **The action returns a result and does not redirect.** On success the client resets the draft and calls `router.push("/shelf")` in one transition. React keeps review on screen until the shelf is ready, so the reset first step never shows. `saveProduct` is called directly, without `useActionState`.
- **`refresh()`, not `updateTag()`.** No shelf data is cached on the server, so there is no tag to invalidate. `refresh()` drops the pages the client router keeps for back and forward navigation, so the shelf seen earlier is not shown without the new product. It is called after the commit, outside the `try`: an error at that point must not look like a failed save.
- **A save can't be cancelled, and a rejected promise means "unknown", not "not saved".** The client shows `unconfirmed` and never retries on its own. A link to the shelf next to the message keeps the draft, unlike Cancel. While the save runs, the fields are read-only and every control that changes or leaves the draft is disabled. A ref flag blocks a second submit until the call settles, and the transition's pending state blocks it until the shelf is shown.

## Alternatives considered

- **One INSERT per ingredient:** 40 round trips for a 40-name label instead of one.
- **One statement with a data-modifying CTE:** atomic without a transaction, but it puts both steps into one harder query. Two plain statements are easier to read, and the product row is checked before the composition is written.
- **Ingredient ids from the client:** they are untrusted input and could link a name to an ingredient the server never matched.
- **`redirect()` in the action:** on the client the call's promise is rejected with a redirect, which the catch would report as `unconfirmed`. Also, `<Activity>` would keep the draft unless the client reset it before leaving.
- **`updateTag()` with nothing cached:** it would invalidate nothing on the server. `refresh()` does exactly what is needed.
- **An idempotency key:** it would make a retry after `unconfirmed` safe, but it needs a schema change and a unique constraint. A duplicate is rare and easy to delete, so this is deferred.
- **`useActionState`:** the form state and errors already live in the draft reducer, and the Save button sits outside the form, because the row editor is a form of its own.

## Consequences

- Saving again after `unconfirmed` can create a duplicate if the first save did commit. The message tells the user to check the shelf first.
- The save SQL is checked only by `pnpm db:check-shelf-schema` on a local database (composition order, "No data" rows, an unknown ingredient id), not in CI. A one-off check confirmed that a failed second INSERT leaves no product behind.
- If the seed changes between review and save, the links stored may differ from the ones shown in review, because the server matches the names again.
- Whether to cache the shelf is decided separately.
- There are no end-to-end tests yet. The flow is covered by unit tests of the reducer, the input validation and the action, plus manual browser checks.
