import { toNextJsHandler } from "better-auth/next-js";

import { auth } from "@/lib/auth";

// Next.js: a catch-all route handler; Better Auth's own router dispatches
// /api/auth/sign-out and the rest. The paths in disabledPaths answer 404.
export const { GET, POST } = toNextJsHandler(auth);
