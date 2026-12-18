"use client";

import Link from "next/link";
import { type ReactNode, useEffect } from "react";

import { refreshSessionHint, useSessionHint } from "@/lib/auth/session-hint";
import { cn } from "@/lib/utils";

interface PublicNavProps {
  // Next.js: <AppNav /> rendered on the server and passed in finished. A
  // Client Component can't import a Server Component, but it can place one it
  // receives as a prop.
  appNav: ReactNode;
  // i18n: translated on the server, so no NextIntlClientProvider is needed.
  labels: { mainNavLabel: string; ingredients: string; signIn: string };
}

const linkClassName =
  "inline-flex h-11 items-center rounded-lg font-medium hover:text-primary";

/**
 * The public header's navigation: the app navigation for a signed-in user,
 * "Ingredients" and "Sign in" for everyone else.
 *
 * Next.js: a client island instead of getSession() in the layout. Reading the
 * session on the server would make every encyclopedia page dynamic. Here the
 * pages stay prerendered, and the browser asks /api/session after hydration.
 */
export function PublicNav({ appNav, labels }: PublicNavProps) {
  const hint = useSessionHint();

  // Next.js: runs on every mount, and again when a page hidden by <Activity>
  // is shown: Activity cleans up effects on hide and re-runs them on show.
  useEffect(() => {
    refreshSessionHint();
  }, []);

  if (hint === true) {
    // The same tab bar as the (app) header on phones, inline from md.
    // data-public-tab-bar lets <body> reserve room for it (app/layout.tsx).
    return (
      <div
        data-public-tab-bar
        className="fixed inset-x-0 bottom-0 z-10 border-t bg-card pb-[env(safe-area-inset-bottom)] md:static md:border-0 md:pb-0"
      >
        {appNav}
      </div>
    );
  }

  return (
    <nav aria-label={labels.mainNavLabel} className="flex gap-6">
      <Link href="/ingredients" className={linkClassName}>
        {labels.ingredients}
      </Link>
      {/* Until the answer comes, "Sign in" keeps its place but can't be seen,
          focused or read, so the header doesn't jump and a signed-in user
          doesn't see it flash. */}
      <Link
        href="/sign-in"
        className={cn(linkClassName, hint === null && "invisible")}
      >
        {labels.signIn}
      </Link>
    </nav>
  );
}
