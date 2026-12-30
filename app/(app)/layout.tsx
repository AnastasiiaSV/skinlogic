import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { MarkSignedIn } from "@/components/mark-signed-in";

import { AppNav } from "./app-nav";

// Each page checks the session itself with requireUser(): a check in this
// layout wouldn't be enough, because layouts don't re-run on navigation.
// Server Actions must check it too. proxy.ts only redirects early.
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const t = await getTranslations("Shell");

  return (
    <>
      <MarkSignedIn />
      {/* One nav for all widths: a bottom tab bar on phones, a top bar from md. */}
      <header className="fixed inset-x-0 bottom-0 z-10 border-t bg-card pb-[env(safe-area-inset-bottom)] md:static md:border-t-0 md:border-b md:pb-0">
        <div className="mx-auto w-full max-w-5xl md:flex md:h-16 md:items-center md:justify-between md:px-page">
          <Link
            href="/"
            className="hidden h-11 items-center rounded-lg text-section text-primary md:inline-flex"
          >
            {t("brand")}
          </Link>
          <AppNav />
        </div>
      </header>
      {/* Bottom padding on phones = 4rem tab bar + 2rem page padding + safe area. */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-page pt-8 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-8">
        {children}
      </main>
    </>
  );
}
