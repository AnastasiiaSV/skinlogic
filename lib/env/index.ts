import { parseEnv } from "@/lib/env/schema";

// No `server-only` here: drizzle.config.ts also imports this file, outside Next.js.
// Secrets are still safe, because Next.js inlines only NEXT_PUBLIC_* into client code.
export const env = parseEnv(process.env);
