import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

// i18n: the plugin points next-intl at ./i18n/request.ts (its default path),
// so server APIs like getTranslations can load the locale and messages.
const withNextIntl = createNextIntlPlugin({
  experimental: {
    // i18n: on next dev/build/typegen, writes messages/en.d.json.ts with the
    // exact message strings as types, so t() checks ICU arguments like {date}.
    // A plain JSON import types every message as `string`.
    createMessagesDeclaration: "./messages/en.json",
  },
});

export default withNextIntl(nextConfig);
