import "server-only";

import { asc, eq } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";

import { db } from "@/lib/db";
import type { ActiveClassId } from "@/lib/db/ids";
import { ingredients } from "@/lib/db/schema";

import { displayName } from "./display";

// Next.js: 'use cache' turns the function into a cache entry keyed by its
// arguments. At build time the result is baked into the prerendered pages, so
// those pages never touch the database at request time.
//
// cacheLife('max'): the longest built-in lifetime (revalidate after 30 days,
// expire after a year). Ingredient data changes only through the seed and a new
// build, so nothing shorter is needed.
//
// cacheTag: labels the entry so it can be invalidated on demand later
// (revalidateTag / updateTag). Nothing invalidates these tags yet.

export async function getIngredientSlugs(): Promise<string[]> {
  "use cache";
  cacheLife("max");
  cacheTag("ingredients");

  const rows = await db
    .select({ slug: ingredients.slug })
    .from(ingredients)
    .orderBy(asc(ingredients.slug));

  return rows.map((row) => row.slug);
}

/** The ingredient with its active class and aliases, or null if there is none. */
export async function getIngredientPage(slug: string) {
  "use cache";
  cacheLife("max");
  cacheTag("ingredients", `ingredient:${slug}`);

  // DB: a relational query. Drizzle builds one SQL statement that loads the class
  // and the aliases as nested JSON, so there is no query per alias (no N+1).
  const ingredient = await db.query.ingredients.findFirst({
    where: (table) => eq(table.slug, slug),
    with: {
      activeClass: true,
      // Ordered by id: the seed inserts the INCI name, the common name, then
      // the other spellings.
      aliases: {
        columns: { label: true, alias: true },
        orderBy: (alias) => [asc(alias.id)],
      },
    },
  });

  return ingredient ?? null;
}

/**
 * Every ingredient of the class, sorted by the name the page shows. Takes only
 * the class id, so all pages of one class share a single cache entry.
 */
export async function getActiveClassMembers(activeClassId: ActiveClassId) {
  "use cache";
  cacheLife("max");
  cacheTag("ingredients", `active-class:${activeClassId}`);

  const rows = await db
    .select({
      slug: ingredients.slug,
      inciName: ingredients.inciName,
      commonName: ingredients.commonName,
    })
    .from(ingredients)
    .where(eq(ingredients.activeClassId, activeClassId));

  // Sorted here, not in SQL: the order must match the displayed name, and an
  // explicit locale keeps it the same on every machine.
  return rows
    .map((row) => ({ slug: row.slug, name: displayName(row) }))
    .toSorted((a, b) => a.name.localeCompare(b.name, "en"));
}
