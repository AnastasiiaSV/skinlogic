import { FlaskConical, Library, ScanLine, SunMoon } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { NavLink } from "./nav-link";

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
        {navItems.map(({ href, labelKey, Icon }) => (
          <li key={href} className="flex-1 md:flex-none">
            <NavLink href={href}>
              <Icon aria-hidden className="size-5" />
              {/* i18n: translated on the server; the client NavLink
                  receives finished text, so it needs no i18n context. */}
              {t(`nav.${labelKey}`)}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
