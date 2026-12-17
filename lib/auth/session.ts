import "server-only";

import { headers } from "next/headers";
import { cache } from "react";

import type { UserId } from "@/lib/db/ids";

import { auth } from "./index";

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
