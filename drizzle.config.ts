import "./lib/env/load";

import { defineConfig } from "drizzle-kit";

import { env } from "./lib/env";

export default defineConfig({
  dialect: "postgresql",
  schema: "./lib/db/schema.ts",
  out: "./lib/db/migrations",
  dbCredentials: { url: env.DATABASE_URL },
  strict: true,
  verbose: true,
});
