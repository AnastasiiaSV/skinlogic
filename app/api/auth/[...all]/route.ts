import { toNextJsHandler } from "better-auth/next-js";

import { auth } from "@/lib/auth";

// Next.js: a catch-all route handler; Better Auth's own router dispatches
// /api/auth/get-session, /api/auth/sign-out and the rest.
export const { GET, POST } = toNextJsHandler(auth);
