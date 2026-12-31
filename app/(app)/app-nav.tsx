import { FlaskConical, Library, ScanLine, SunMoon } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { NavLink } from "./nav-link";
import { navLinkClassName } from "./nav-link-class";

// Items hold a message key, not text: the label is resolved with t() at render.
// `as const` keeps the keys literal, so t(`nav.${labelKey}`) is type-checked.
const navItems = [
  { href: "/shelf", labelKey: "shelf", Icon: Library },
  { href: "/scan", labelKey: "scan", Icon: ScanLine },
  { href: "/routine", labelKey: "routine", Icon: SunMoon },
  { href: "/ingredients", labelKey: "ingredients", Icon: FlaskConical },
] as const;

/**
 * The app navigation: the (app) header, and the public header for signed-in
 * users. Without positioning: each header places it, as a bottom tab bar on
 * phones and in the top bar from md.
 */
export async function AppNav() {
  const t = await getTranslations("Shell");

  return (
    <nav aria-label={t("mainNavLabel")}>
      <ul className="flex gap-1 p-1 md:p-0">
        {navItems.map(({ href, labelKey, Icon }) => {
          const content = (
            <>
              <Icon aria-hidden className="size-5" />
              {/* i18n: translated on the server; the client NavLink
                  receives finished text, so it needs no i18n context. */}
              {t(`nav.${labelKey}`)}
            </>
          );

          return (
            <li key={href} className="flex-1 md:flex-none">
              {/* Next.js: usePathname() in NavLink is request data on a
                  dynamic route without generateStaticParams (/shelf/[id]):
                  the path is unknown at build time, and reading it outside
                  <Suspense> fails the build. On routes with a known path the
                  boundary prerenders in full and the fallback never shows.
                  Elsewhere the shell has the same link without the active
                  state, which streams in with the page. */}
              <Suspense
                fallback={
                  <Link href={href} className={navLinkClassName}>
                    {content}
                  </Link>
                }
              >
                <NavLink href={href}>{content}</NavLink>
              </Suspense>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
