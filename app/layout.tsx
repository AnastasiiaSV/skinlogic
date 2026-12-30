import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { getLocale, getTranslations } from "next-intl/server";

import { env } from "@/lib/env";

import "./globals.css";

// Next.js: next/font downloads the font at build time and serves it from our
// own domain, so the browser never calls Google. It also generates a fallback
// font with matching metrics, so text doesn't shift when the real font loads.
const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

// Next.js: `generateMetadata` instead of a static `metadata` object, because
// the strings come from an async call. `template` applies to child segments
// that set their own title; `default` is used when they don't.
export async function generateMetadata(): Promise<Metadata> {
  // i18n: getTranslations is the async, server-only API. It works outside
  // React components (here, in generateMetadata), where hooks can't run.
  const t = await getTranslations("Metadata");
  return {
    title: {
      template: t("titleTemplate"),
      default: t("defaultTitle"),
    },
    description: t("description"),
    // Next.js: social networks need absolute image URLs. Relative ones (such as
    // the URL Next generates for an opengraph-image file) are resolved against
    // this base. Without it Next falls back to localhost and warns at build.
    metadataBase: new URL(env.SITE_URL),
    // Next.js: inherited by every page. X reads og:image when there is no
    // twitter:image, so this only asks for the large card layout.
    twitter: { card: "summary_large_image" },
  };
}

// Next.js: separate from `metadata` because the browser needs these values for
// the first paint. Metadata can be streamed in later; viewport can't.
export const viewport: Viewport = {
  // Same value as --background in globals.css; a meta tag can't read CSS variables.
  themeColor: "#fbf9f4",
  // Draw under the notch and home indicator; enables env(safe-area-inset-*).
  viewportFit: "cover",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // i18n: no NextIntlClientProvider here. It goes into the layout of the route
  // group whose Client Components call t() (so far (focused)), with only the
  // namespaces they use: here it would add messages to every public page.
  const locale = await getLocale();

  return (
    <html lang={locale} className={`${plusJakartaSans.variable} antialiased`}>
      {/* On phones the public header can show the app's tab bar, fixed at the
          bottom (PublicNav). The padding keeps the footer from hiding under
          it: 4rem of links + its 1px top border + safe area. In (app) the tab
          bar has no data-public-tab-bar; there <main> reserves the room. */}
      <body className="flex min-h-dvh flex-col max-md:has-[[data-public-tab-bar]]:pb-[calc(4rem+1px+env(safe-area-inset-bottom))]">
        {children}
      </body>
    </html>
  );
}
