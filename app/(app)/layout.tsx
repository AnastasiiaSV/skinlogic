import { FlaskConical, Library, ScanLine, SunMoon } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { NavLink } from "./nav-link";

// Items hold a message key, not text: the label is resolved with t() at render.
// `as const` keeps the keys literal, so t(`nav.${labelKey}`) is type-checked.
const navItems = [
  { href: "/shelf", labelKey: "shelf", Icon: Library },
  { href: "/scan", labelKey: "scan", Icon: ScanLine },
  { href: "/routine", labelKey: "routine", Icon: SunMoon },
  // TODO(auth): /ingredients is in (public), so this link leaves the app
  // navigation behind. Once there are sessions, the (public) header should show
  // app navigation to signed-in users.
  { href: "/ingredients", labelKey: "ingredients", Icon: FlaskConical },
] as const;

// Each page checks the session itself with requireUser(): a check in this
// layout wouldn't be enough, because layouts don't re-run on navigation.
// Server Actions must check it too. /shelf does. TODO(auth): /scan and
// /routine are stubs without a check yet; task 12 adds it.
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const t = await getTranslations("Shell");

  return (
    <>
      {/* One nav for all widths: a bottom tab bar on phones, a top bar from md. */}
      <header className="fixed inset-x-0 bottom-0 z-10 border-t bg-card pb-[env(safe-area-inset-bottom)] md:static md:border-t-0 md:border-b md:pb-0">
        <div className="mx-auto w-full max-w-5xl md:flex md:h-16 md:items-center md:justify-between md:px-page">
          <Link
            href="/"
            className="hidden h-11 items-center rounded-lg text-section text-primary md:inline-flex"
          >
            {t("brand")}
          </Link>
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
        </div>
      </header>
      {/* Bottom padding on phones = 4rem tab bar + 2rem page padding + safe area. */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-page pt-8 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-8">
        {children}
      </main>
    </>
  );
}
