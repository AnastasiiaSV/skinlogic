import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import type { UserId } from "@/lib/db/ids";

import { auth } from "./index";
import { authPageHref } from "./next-path";

export type Session = { user: { id: UserId; email: string } };

// Next.js: cache deduplicates calls within one server render, so a layout and
// a page that both ask for the session hit the database once. Server Actions
// and route handlers are not a render: there every call runs the query.
export const getSession = cache(async (): Promise<Session | null> => {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    return null;
  }

  // Only what the app needs. The raw result holds the session token, which must
  // never be passed on, for example as props to a Client Component.
  return {
    user: {
      // Better Auth types ids as string; the column is a uuid (see auth-schema).
      id: session.user.id as UserId,
      email: session.user.email,
    },
  };
});

/**
 * The signed-in user, or a redirect to /sign-in. Call it in every page and
 * Server Action that shows or changes the user's data: layouts don't re-run
 * on navigation, and proxy.ts is only a UX shortcut, not the security check.
 *
 * `next` is where to come back after sign-in: the calling page's own path,
 * e.g. requireUser("/scan"). A Server Component doesn't know its URL, so the
 * page passes it as a literal.
 */
export async function requireUser(next: string): Promise<Session["user"]> {
  const session = await getSession();
  if (!session) {
    redirect(authPageHref("/sign-in", next));
  }
  return session.user;
}
