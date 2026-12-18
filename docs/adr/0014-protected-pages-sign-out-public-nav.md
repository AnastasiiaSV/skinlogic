# 0014: Protected pages, sign-out and navigation in the public header

Status: Accepted · Date: 2026-12-18 · Amends ADR 0013 (session length, `"use cache: private"`)

## Context

ADR 0013 added accounts. Pages under `(app)` (`/shelf`, `/scan`, `/routine`) check the session with `requireUser()` inside `<Suspense>`, so a signed-out visitor gets a `200` and a `<meta http-equiv="refresh">` instead of a real redirect. There was no sign-out, no way back to the requested page after sign-in, and the public header always showed "Sign in". Encyclopedia pages are prerendered (ADR 0009) and must stay so. In Next.js 16 a Server Action is a `POST` to the current page's URL, and the client router hides visited pages with React `<Activity>` instead of unmounting them.

## Decision

- **`proxy.ts` checks only that the session cookie exists** (`getSessionCookie`, no database query), only for `GET` and `HEAD`, with the matcher `/shelf`, `/scan`, `/routine` and their subpaths. Without the cookie it answers `307` to `/sign-in?next=<path and query>`. Other methods pass, so a Server Action posted after the cookie is gone isn't broken by a redirect. `/sign-in` and `/sign-up` are outside the matcher.
- **`requireUser(next)` on every page** stays the access check. The page passes its own path, because a Server Component does not know its URL.
- **`next` is allowlisted**: a string up to 512 characters, starting with one `/`, without `\` or control characters, on our origin after URL normalization, equal to an app page or under one. The hash is dropped; anything else becomes `/shelf`. Pages and the Server Actions both check it.
- **Signed-in users on `/sign-in` and `/sign-up` are sent to `next`** only after `getSession()` finds a real session in the database.
- **Sign-out is a Server Action** that deletes the session row and the cookie. With JavaScript the client calls it and then runs `window.location.replace("/")`. Without JavaScript the form posts to the same action, and `requireUser()` redirects to `/sign-in`. The button is in the static shell of `/shelf`, so it is visible without JavaScript.
- **Sessions last 30 days and are never extended** (`expiresIn`, `disableSessionRefresh`).
- **Better Auth gets a logger** that keeps the message and reduces each argument to error name and codes, or `"[omitted]"`.
- **The public header uses a client island.** After hydration it asks `GET /api/session`, which answers `{ signedIn }` with `Cache-Control: private, no-store`, and shows the app navigation to signed-in users. Until then "Sign in" is `invisible`. A module-level store (`useSyncExternalStore`) keeps the last answer across client navigations; app pages set it to `true`. Better Auth's `/get-session` HTTP path is closed.
- **`"use cache: private"` is not used** for session reads. This settles the question ADR 0013 deferred.

## Alternatives considered

- **Full session check in proxy.** A database query on every matched request, and pages would still need their own check, because a matcher can silently stop covering a route.
- **Redirecting signed-in users away from `/sign-in` in proxy.** With a fake cookie it loops: proxy sends `/sign-in` to `/shelf`, `requireUser()` sends it back.
- **`redirect("/")` at the end of the sign-out action.** The previous pages stay in the DOM hidden by `<Activity>`, including the user's email, until a reload.
- **Reloading from an effect after the action's state update.** Clearing the cookie makes Next re-render the current page in the same response; `requireUser()` there redirects to `/sign-in` and unmounts the button before the effect runs.
- **`"use cache: private"` for the session.** A cached session outlived a sign-out in another tab. The gain is small: headings are already in the static shell.
- **`getSession()` in the public layout.** Every encyclopedia page would become dynamic.
- **Better Auth's `/api/auth/get-session` from the client.** Its JSON contains the session token.
- **Sliding sessions with the cookie refreshed only in actions and route handlers.** Reading the session during a Server Component render extends the row but cannot set the cookie, so the two drift apart unless every refresh is routed through an action.

## Consequences

- With a fake or expired cookie, proxy lets the request through and the page answers `200` with a meta refresh instead of `307`. No private data is sent.
- Without JavaScript `next` is lost: the hidden field streams in and stays outside the form, so sign-in lands on `/shelf`.
- A signed-in user sees the sign-in form for about 0.2 s before the redirect streams in.
- If deleting the session row fails, Better Auth only logs it: the cookie is cleared and the user sees a normal sign-out, but the row stays valid until it expires.
- A session ends 30 days after sign-in, even for an active user.
- After signing out in another tab, a public tab shows the app navigation until its island mounts again. Following it leads to `/sign-in`.
- On desktop "Ingredients" shifts left when the other items appear (CLS measured at 0.004–0.008).
- Each mount of the island makes one `/api/session` request; concurrent ones share it.
- The logger sees only `warn` and `error`, because Better Auth filters lower levels before calling it, and its arguments are reduced to names and codes, so debugging has less detail.
