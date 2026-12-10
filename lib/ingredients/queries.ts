import "server-only";

import { asc, eq, like } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";

import { db } from "@/lib/db";
import type { ActiveClassId } from "@/lib/db/ids";
import { activeClasses, ingredientAliases, ingredients } from "@/lib/db/schema";

import { displayName, type IngredientGroup, ingredientGroup } from "./display";
import { normalizeIngredientName } from "./normalize";
import { escapeLikePattern, rankSearchResults } from "./search";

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

export interface IngredientListEntry {
  slug: string;
  name: string;
  /** Only when it differs from the name, i.e. the ingredient has a common name. */
  inciName: string | null;
  group: IngredientGroup | null;
}

/** Every ingredient, sorted by the name the encyclopedia shows. */
export async function getIngredientList(): Promise<IngredientListEntry[]> {
  "use cache";
  cacheLife("max");
  cacheTag("ingredients");

  // DB: one query with a LEFT JOIN, so ingredients without a class stay in the
  // list. Drizzle returns the nested activeClass as null when the join found
  // no row.
  const rows = await db
    .select({
      slug: ingredients.slug,
      inciName: ingredients.inciName,
      commonName: ingredients.commonName,
      isFragrance: ingredients.isFragrance,
      isPotentialIrritant: ingredients.isPotentialIrritant,
      activeClass: { name: activeClasses.name },
    })
    .from(ingredients)
    .leftJoin(activeClasses, eq(ingredients.activeClassId, activeClasses.id));

  return rows
    .map(toListEntry)
    .toSorted((a, b) => a.name.localeCompare(b.name, "en"));
}

function toListEntry(row: {
  slug: string;
  inciName: string;
  commonName: string | null;
  isFragrance: boolean;
  isPotentialIrritant: boolean;
  activeClass: { name: string } | null;
}): IngredientListEntry {
  return {
    slug: row.slug,
    name: displayName(row),
    inciName: row.commonName === null ? null : row.inciName,
    group: ingredientGroup(row),
  };
}

/**
 * Ingredients with an alias that contains the query, best match first. An
 * empty query returns the full (cached) list.
 *
 * Not cached: the key would be whatever a visitor types, and each one would be
 * a new cache entry.
 */
export async function searchIngredients(
  query: string,
): Promise<IngredientListEntry[]> {
  const normalizedQuery = normalizeIngredientName(query);
  if (normalizedQuery === "") {
    return getIngredientList();
  }

  // DB: aliases are stored normalized (lowercase, CHECK on the table), and the
  // query is normalized the same way, so a case-sensitive LIKE finds every
  // match; ILIKE would only add case folding on every row.
  // The pattern is sent as a bound parameter, and escaping keeps "%" and "_"
  // in the query literal, so "%" does not match every alias.
  const rows = await db
    .select({
      alias: ingredientAliases.alias,
      slug: ingredients.slug,
      inciName: ingredients.inciName,
      commonName: ingredients.commonName,
      isFragrance: ingredients.isFragrance,
      isPotentialIrritant: ingredients.isPotentialIrritant,
      activeClass: { name: activeClasses.name },
    })
    .from(ingredientAliases)
    .innerJoin(ingredients, eq(ingredientAliases.ingredientId, ingredients.id))
    .leftJoin(activeClasses, eq(ingredients.activeClassId, activeClasses.id))
    .where(
      like(ingredientAliases.alias, `%${escapeLikePattern(normalizedQuery)}%`),
    );

  return rankSearchResults(
    rows.map((row) => ({ alias: row.alias, entry: toListEntry(row) })),
    normalizedQuery,
  );
}
