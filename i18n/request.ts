import { getRequestConfig } from "next-intl/server";

// Supported locales. Adding a language = a new entry here + messages/<locale>.json.
export const locales = ["en"] as const;
export type Locale = (typeof locales)[number];

// i18n: the locale is a constant, not read from cookies, headers or the URL.
// Any of those is request data, which would make every page that renders text
// dynamic. A constant keeps static pages static (and prerenderable at build).
const locale: Locale = "en";

// i18n: next-intl calls this once per request (memoized with React `cache`) for
// every server-side getTranslations/getLocale. We deliberately don't touch the
// `requestLocale` param: reading it makes next-intl read request headers.
export default getRequestConfig(async () => ({
  locale,
  messages: (await import(`../messages/${locale}.json`)).default,
  // i18n: dates are formatted at build time. Without a fixed time zone, the
  // date on a page would depend on the machine that built it.
  timeZone: "UTC",
}));
