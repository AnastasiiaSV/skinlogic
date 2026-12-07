// Next.js: the build fails if a Client Component imports this file, even indirectly.
import "server-only";

import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import * as schema from "@/lib/db/schema";
import { env } from "@/lib/env";

const globalForDb = globalThis as typeof globalThis & { dbPool?: Pool };

// DB: opening a Postgres connection is slow and the server allows a limited number,
// so requests share a pool. It connects on the first query, not on import.
const pool =
  globalForDb.dbPool ?? new Pool({ connectionString: env.DATABASE_URL });

// Next.js: hot reload re-runs this module in dev. Without the global, every edit
// would leave another open pool behind.
if (process.env.NODE_ENV !== "production") {
  globalForDb.dbPool = pool;
}

export const db = drizzle({ client: pool, schema });
