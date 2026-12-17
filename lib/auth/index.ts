import "server-only";

import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";

import { db } from "@/lib/db";
import * as schema from "@/lib/db/schema";
import { env } from "@/lib/env";

import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "./credentials";

export const auth = betterAuth({
  baseURL: env.SITE_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
    // Our tables are users, sessions, ...; Better Auth's models are user, session.
    usePlural: true,
    // DB: sign-up inserts the user and the account holding the password hash.
    // In one transaction both rows are saved or neither is, so a failure cannot
    // leave a user who has no way to sign in. Off by default in the adapter.
    transaction: true,
  }),
  advanced: {
    // DB: let Postgres generate the uuid (gen_random_uuid() default) instead of
    // Better Auth's own random string ids, which would not fit a uuid column.
    database: { generateId: "uuid" },
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: PASSWORD_MIN_LENGTH,
    maxPasswordLength: PASSWORD_MAX_LENGTH,
  },
  // Sign-up and sign-in go only through our Server Actions, which call
  // auth.api.* directly. Better Auth's rate limiter covers only its HTTP
  // endpoints, and our Zod validation covers only the actions, so leaving both
  // open would mean two entrances with half the protection each. Closing the
  // HTTP paths leaves one place to validate and, in week 4, to rate-limit.
  // This affects only the HTTP router: auth.api.signUpEmail still works.
  disabledPaths: ["/sign-up/email", "/sign-in/email"],
  // Next.js: a Server Action cannot return a Set-Cookie header the way a route
  // handler does; cookies must be set through next/headers. nextCookies() copies
  // the cookies Better Auth sets into it. Without it, sign-in succeeds on the
  // server but the browser never gets the session cookie. It must stay last, so
  // it sees the cookies set by every plugin before it.
  plugins: [nextCookies()],
});
