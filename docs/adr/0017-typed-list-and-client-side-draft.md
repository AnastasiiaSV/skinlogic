# 0017: Adding a product from a typed list, with a client-side draft

Status: Accepted · Date: 2026-12-30

## Context

A product can be added without a photo: the user pastes or types the ingredient list. A person reviews and corrects the list before it is saved (ADR 0002); later, a photo becomes one more source for the same review. A missed active is a missed conflict (ADR 0006), so a list must never be shortened silently. Parsing and matching exist as functions (ADR 0016); saving a product is a separate step that does not exist yet.

## Decision

- **A `(focused)` route group** with its own layout and no app navigation holds `/scan`. A page cannot opt out of its parent's layout, so the flow left `(app)`. The URL is unchanged, and all groups share the root layout.
- **The draft is client state:** a pure reducer (`draft.ts`) with named actions and unit tests. With Cache Components, Next.js hides a page with React `<Activity>` instead of unmounting it, so the draft survives navigation. It is reset explicitly: by Cancel now, by saving later.
- **Two read-only Server Actions:** `matchList` parses the text and matches every name in one query; `matchName` matches one name as typed, without the parser, so the user can also fix a parsing mistake. Both take `unknown`, validate it with Zod, check the session with `getSession()`, and return the code `sessionExpired` instead of redirecting.
- **Limits reject input, never cut it:** 10,000 characters, 150 names, 300 characters per name. The fields have no `maxLength`, because the browser cuts pasted text without telling the user.
- **Cancelling a request happens on the client.** Each call races a promise that Cancel resolves; a late answer is ignored and changes nothing. The form's pending state ends at once.
- **The client checks what only it knows:** duplicate names and the number of rows in the draft. Everything about trusting the input (type, length, null characters, session) is checked by the server.
- **Review shows what a name was matched to** when the label says something else ("Squalane (Retinol)" → "Matched to Squalane"), and "No data" when it is not in the database.
- **Sending the step 1 text back unchanged** resumes review with the edited rows instead of parsing the text again.
- **`NextIntlClientProvider` lives in the `(focused)` layout** and receives only the three namespaces the flow uses.

## Alternatives considered

- **A draft table in the database:** a table, ownership checks and cleanup for data that lives for minutes.
- **The step in the URL, or the draft in `localStorage`:** a URL step has no data after a reload; storage has to be cleaned up and outlives the session.
- **`useRouter().bfcacheId` as a `key`:** it resets the draft on every fresh navigation, including the return after signing in again. The Next.js documentation recommends explicit resets.
- **A route handler instead of Server Actions:** the input is too large for a `GET`, and the per-user result gains nothing from HTTP caching.
- **`requireUser()` in the actions:** its redirect would discard what the user typed.
- **The provider in the root layout:** the scan messages would be in the payload of every public page.
- **Parsing unchanged text again:** it undoes manual fixes the parser cannot reproduce, such as a name with a comma in it.

## Consequences

- Next.js keeps up to three routes hidden. After visiting three other pages, or after a reload, the draft is gone.
- Changed text is parsed in full, so fixes the parser cannot reproduce are lost.
- Server Actions run one at a time. A cancelled request still finishes on the server, and the next request waits for it.
- A new row is added at the end; another position needs "Edit as text".
- For saving: the client will send only the names, and the server will decide the ingredient links itself. An ingredient id from the client is untrusted input.
- The UI is covered by unit tests of the reducer, the input validation and the actions, plus manual browser checks. There are no end-to-end tests yet.
