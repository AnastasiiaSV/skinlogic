# 0008: next-intl with a constant locale, no locale routing

Status: Accepted · Date: 2026-12-09

## Context

The MVP ships in English only. Still, user-facing text should not be hardcoded in components: a second language should be a new messages file, not a refactor of every page.

Two constraints shape the setup. First, the app uses Cache Components, and the public pages (landing, later the ingredient encyclopedia) must stay statically prerendered. Any read of request data (cookies, headers) while rendering makes a page dynamic. Second, a typo in a message key should fail the build, not render a raw key in production.

## Decision

- **next-intl, without i18n routing.** There is no `[locale]` segment and no locale logic in the proxy. URLs stay as they are.
- **The locale is a constant** (`'en'`) in `i18n/request.ts`. The request config ignores next-intl's `requestLocale` parameter: reading it makes next-intl read request headers.
- **Messages live in `messages/en.json`**, namespaced by feature (`Shell`, `HomePage`, `ShelfPage`, …). Server Components and `generateMetadata` use `getTranslations`.
- **Keys are type-checked** through next-intl's `AppConfig` augmentation in `global.ts`, which types `Messages` as the shape of `en.json`. It is a `.ts` file on purpose: `skipLibCheck` skips all `.d.ts` files, and an augmentation that fails to apply there does so silently, leaving `t()` accepting any string.
- **No `NextIntlClientProvider` yet.** No Client Component translates text today; the one client island (`NavLink`) receives text already translated on the server. By default the provider serializes all messages into the client payload, so it will be added with only the namespaces client components need.

`next build` confirms every previously static route is still prerendered (`○`).

## Alternatives considered

- **Locale routing (`/en/...`).** Standard for multilingual sites and good for SEO per language, but it adds a segment to every route and redirect logic to the proxy for a single language. It can be added later; next-intl supports it without changing how components call `t()`.
- **Locale from a cookie or `Accept-Language`.** Lets users switch without URL changes, but makes every page that renders text dynamic, which defeats static encyclopedia pages.
- **A plain constants module instead of a library.** Simplest today, but brings no ICU plurals, formatting or typed namespaces, and would be replaced as soon as a second language appears.
- **`createMessagesDeclaration`** (types ICU arguments such as `{count}`). Not needed while no message has arguments; it also requires `allowArbitraryExtensions` and a generated file. To be enabled with the first such message.

## Consequences

- Pages and layouts that render text become `async` and call `getTranslations`; static `metadata` exports become `generateMetadata`.
- Adding a language means adding it to `locales`, a messages file, and choosing how the locale is selected. That choice (routing vs. cookie) is deferred, and the cookie option has the static-rendering cost described above.
- The first Client Component that calls `useTranslations` will fail at runtime until the provider is added; the error message from next-intl names the cause.
