import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { AppNav } from "../(app)/app-nav";

import { PublicNav } from "./public-nav";

// Next.js: a folder in parentheses is a route group. It gives its pages a shared
// layout without adding a URL segment: (public)/page.tsx is still "/".
//
// TODO(not-found): the root app/not-found.tsx is outside both route groups, so
// this layout won't wrap it. It must render the public header and footer itself,
// and set a custom <title> for the 404.
//
// TODO(not-found): a 404 rendered at request time (e.g. an unknown ingredient
// slug) is served as an error shell, with its markup only in the RSC payload.
// Rewrite unknown slugs to a static 404 in proxy.ts, together with rate limiting.
export default async function PublicLayout({ children }: LayoutProps<"/">) {
  const t = await getTranslations("Shell");

  return (
    <>
      <header className="border-b bg-card">
        <div className="mx-auto flex h-16 w-full max-w-160 items-center justify-between px-page">
          <Link
            href="/"
            className="inline-flex h-11 items-center rounded-lg text-section text-primary"
          >
            {t("brand")}
          </Link>
          <PublicNav
            appNav={<AppNav />}
            labels={{
              mainNavLabel: t("mainNavLabel"),
              ingredients: t("nav.ingredients"),
              signIn: t("signIn"),
            }}
          />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-160 flex-1 flex-col px-page py-8">
        {children}
      </main>
      <footer className="border-t pb-[env(safe-area-inset-bottom)]">
        <p className="mx-auto w-full max-w-160 px-page py-4 text-caption text-muted-foreground">
          {t("disclaimer")}
        </p>
      </footer>
    </>
  );
}
