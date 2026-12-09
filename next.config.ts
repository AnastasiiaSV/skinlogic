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
const withNextIntl = createNextIntlPlugin();

export default withNextIntl(nextConfig);
