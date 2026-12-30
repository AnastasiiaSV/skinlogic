import "server-only";

import { eq, inArray } from "drizzle-orm";

import { db } from "@/lib/db";
import type { IngredientId } from "@/lib/db/ids";
import { activeClasses, ingredientAliases, ingredients } from "@/lib/db/schema";

import {
  displayName,
  type IngredientGroup,
  ingredientGroup,
  isNamedOnLabel,
} from "./display";
import { findIngredient, getLookupNames } from "./match";

export interface IngredientMatch {
  /** The name as given, unchanged. */
  label: string;
  /** null means "No data": the name is not in our database. */
  ingredient: {
    id: IngredientId;
    slug: string;
    name: string;
    /** false: the label says something else, so review shows what it was matched to. */
    isNamedOnLabel: boolean;
    group: IngredientGroup | null;
  } | null;
}

/**
 * Links each label to an ingredient: one entry per label, in the same order.
 * The rules are in ./match.ts; this function only fetches the aliases they need.
 *
 * Checks no session: it reads only the public ingredient reference. The Server
 * Action that calls it checks the session and limits the number of labels.
 *
 * Not cached: the key would be whatever a user pastes, each a new cache entry.
 * Lives outside queries.ts because that module imports next/cache, which
 * cannot be loaded outside Next.js.
 */
export async function matchIngredients(
  labels: readonly string[],
): Promise<IngredientMatch[]> {
  const lookupNames = new Set(labels.flatMap(getLookupNames));
  if (lookupNames.size === 0) {
    return labels.map((label) => ({ label, ingredient: null }));
  }

  // DB: one query for the whole list. A query per name (N+1) would make a
  // 40-name label 40 round trips to the database; here it is one, and the
  // rules then run in memory. The UNIQUE constraint on alias is backed by a
  // B-tree index, which serves `alias IN (…)` with one index lookup per name.
  const rows = await db
    .select({
      alias: ingredientAliases.alias,
      id: ingredients.id,
      slug: ingredients.slug,
      inciName: ingredients.inciName,
      commonName: ingredients.commonName,
      isFragrance: ingredients.isFragrance,
      isPotentialIrritant: ingredients.isPotentialIrritant,
      activeClass: { name: activeClasses.name },
    })
    .from(ingredientAliases)
    .innerJoin(ingredients, eq(ingredientAliases.ingredientId, ingredients.id))
    // DB: LEFT JOIN, because most ingredients have no active class: an inner
    // join would drop them and turn them into "No data".
    .leftJoin(activeClasses, eq(ingredients.activeClassId, activeClasses.id))
    .where(inArray(ingredientAliases.alias, [...lookupNames]));

  const byAlias = new Map(rows.map((row) => [row.alias, row]));

  return labels.map((label) => {
    const row = findIngredient(label, byAlias);
    return {
      label,
      ingredient:
        row === null
          ? null
          : {
              id: row.id,
              slug: row.slug,
              name: displayName(row),
              // Depends on the label, not only on the ingredient: computed here.
              isNamedOnLabel: isNamedOnLabel(label, row),
              group: ingredientGroup(row),
            },
    };
  });
}
