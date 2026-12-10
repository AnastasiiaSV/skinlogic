import "server-only";

import { eq, like } from "drizzle-orm";

import { db } from "@/lib/db";
import { activeClasses, ingredientAliases, ingredients } from "@/lib/db/schema";

import { escapeLikePattern } from "./search";

/**
 * The SQL of the encyclopedia search: every alias that contains the query,
 * with its ingredient. Returned unexecuted, so searchIngredients awaits it and
 * scripts/explain-search.ts measures the very same statement.
 *
 * Lives outside queries.ts because that module imports next/cache, which the
 * script cannot load outside Next.js.
 *
 * `normalizedQuery` must be normalized with normalizeIngredientName and not
 * empty.
 */
export function buildIngredientSearchQuery(normalizedQuery: string) {
  // DB: aliases are stored normalized (lowercase, CHECK on the table), and the
  // query is normalized the same way, so a case-sensitive LIKE finds every
  // match; ILIKE would only add case folding on every row.
  // The pattern is sent as a bound parameter, and escaping keeps "%" and "_"
  // in the query literal, so "%" does not match every alias.
  return db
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
}
