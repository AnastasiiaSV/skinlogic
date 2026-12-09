import "@/lib/env/load";

import { inArray, notInArray, sql, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";

import { db } from "@/lib/db";
import {
  activeClasses,
  ingredientAliases,
  ingredients,
  type ActiveClass,
  type Ingredient,
} from "@/lib/db/schema";

import { activeClasses as activeClassData } from "./data/active-classes";
import { ingredients as ingredientData } from "./data/ingredients";
import { collectAliases, parseSeed, type SeedData } from "./schema";

// `satisfies` makes a new table column a type error here until the seed handles it.
const activeClassContent = {
  name: activeClasses.name,
  description: activeClasses.description,
  usageNote: activeClasses.usageNote,
} satisfies Record<keyof Omit<ActiveClass, "id" | "slug">, PgColumn>;

const ingredientContent = {
  inciName: ingredients.inciName,
  commonName: ingredients.commonName,
  description: ingredients.description,
  functions: ingredients.functions,
  activeClassId: ingredients.activeClassId,
  isFragrance: ingredients.isFragrance,
  isPotentialIrritant: ingredients.isPotentialIrritant,
  cosingRef: ingredients.cosingRef,
} satisfies Record<
  keyof Omit<Ingredient, "id" | "slug" | "createdAt" | "updatedAt">,
  PgColumn
>;

async function seed() {
  // The pool connects on the first query, so invalid data never reaches the database.
  const data = parseSeed({
    activeClasses: activeClassData,
    ingredients: ingredientData,
  });

  // DB: all statements in a transaction are saved together or not at all. Other
  // connections never see ingredients whose aliases are deleted but not re-added.
  await db.transaction(async (tx) => {
    // DB: an upsert is one INSERT that turns into an UPDATE when the slug exists,
    // so ids stay the same between runs.
    await tx
      .insert(activeClasses)
      .values(data.activeClasses)
      .onConflictDoUpdate({
        target: activeClasses.slug,
        ...overwriteIfChanged(activeClassContent),
      });

    const classIds = new Map(
      (await tx.select().from(activeClasses)).map((row) => [row.slug, row.id]),
    );

    await tx
      .insert(ingredients)
      .values(
        data.ingredients.map((row) => ({
          slug: row.slug,
          inciName: row.inciName,
          commonName: row.commonName,
          description: row.description,
          functions: row.functions,
          activeClassId:
            row.activeClass === null ? null : getId(classIds, row.activeClass),
          isFragrance: row.isFragrance,
          isPotentialIrritant: row.isPotentialIrritant,
          cosingRef: row.cosingRef,
        })),
      )
      .onConflictDoUpdate({
        target: ingredients.slug,
        ...overwriteIfChanged(ingredientContent),
      });

    // Not RETURNING: an upsert does not return the rows it left unchanged.
    const slugs = data.ingredients.map((row) => row.slug);
    const ingredientIds = new Map(
      (
        await tx
          .select({ slug: ingredients.slug, id: ingredients.id })
          .from(ingredients)
          .where(inArray(ingredients.slug, slugs))
      ).map((row) => [row.slug, row.id]),
    );

    // Delete all aliases before inserting any: otherwise an alias that moved to
    // another ingredient would hit UNIQUE(alias).
    await tx
      .delete(ingredientAliases)
      .where(
        inArray(ingredientAliases.ingredientId, [...ingredientIds.values()]),
      );
    await tx.insert(ingredientAliases).values(
      data.ingredients.flatMap((ingredient) =>
        collectAliases(ingredient).map(({ label, alias }) => ({
          ingredientId: getId(ingredientIds, ingredient.slug),
          label,
          alias,
        })),
      ),
    );
  });

  console.log(
    `Seeded ${data.activeClasses.length} active classes and ${data.ingredients.length} ingredients.`,
  );
  await warnAboutLeftovers(data);
}

/** Upsert options that skip identical rows, so updated_at changes only with content. */
function overwriteIfChanged(columns: Record<string, PgColumn>) {
  // DB: in ON CONFLICT, `excluded` is the row that the INSERT tried to add.
  const set: Record<string, SQL> = Object.fromEntries(
    Object.entries(columns).map(([key, column]) => [
      key,
      sql`excluded.${sql.identifier(column.name)}`,
    ]),
  );
  const current = sql.join(Object.values(columns), sql`, `);
  const incoming = sql.join(Object.values(set), sql`, `);

  // DB: IS DISTINCT FROM is `<>` that treats NULL as an ordinary value.
  return {
    set,
    setWhere: sql`(${current}) is distinct from (${incoming})`,
  };
}

/** Rows removed from the seed files stay: users' products may reference them. */
async function warnAboutLeftovers(data: SeedData) {
  const leftovers = [
    ...(await db
      .select({ slug: activeClasses.slug })
      .from(activeClasses)
      .where(
        notInArray(
          activeClasses.slug,
          data.activeClasses.map((row) => row.slug),
        ),
      )),
    ...(await db
      .select({ slug: ingredients.slug })
      .from(ingredients)
      .where(
        notInArray(
          ingredients.slug,
          data.ingredients.map((row) => row.slug),
        ),
      )),
  ];

  if (leftovers.length > 0) {
    const slugs = leftovers.map((row) => row.slug).join(", ");
    console.warn(`In the database but not in the seed files: ${slugs}`);
  }
}

function getId<Id>(ids: Map<string, Id>, slug: string): Id {
  const id = ids.get(slug);
  if (id === undefined) {
    throw new Error(`No id for "${slug}"`);
  }
  return id;
}

seed()
  .catch((error: unknown) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  // The pool keeps the process alive until it is closed.
  .finally(() => db.$client.end());
