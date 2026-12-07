import "@/lib/env/load";

import { sql } from "drizzle-orm";

import { db } from "@/lib/db";

async function seed() {
  // Ingredients and conflict rules are added together with the schema.
  await db.execute(sql`select 1`);
  console.log("Database is reachable. Nothing to seed yet.");
}

seed()
  .catch((error: unknown) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  // The pool keeps the process alive until it is closed.
  .finally(() => db.$client.end());
