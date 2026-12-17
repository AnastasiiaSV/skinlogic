import { relations, sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import type { IngredientFunction } from "@/lib/ingredients/functions";

import type { ActiveClassId, IngredientAliasId, IngredientId } from "./ids";

// drizzle-kit and the Better Auth adapter both read this file, so it has to
// expose the auth tables too.
export * from "./auth-schema";

export const activeClasses = pgTable("active_classes", {
  // DB: Postgres generates the id; ALWAYS rejects ids supplied by an insert.
  // $type changes only the TypeScript type, the column stays an integer.
  id: integer("id")
    .primaryKey()
    .generatedAlwaysAsIdentity()
    .$type<ActiveClassId>(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description"),
  // Practical advice on using the class (time of day, sun care). Never about
  // combining it with other actives: that is what the conflict rules are for.
  usageNote: text("usage_note"),
});

export const ingredients = pgTable(
  "ingredients",
  {
    id: integer("id")
      .primaryKey()
      .generatedAlwaysAsIdentity()
      .$type<IngredientId>(),
    slug: text("slug").notNull().unique(),
    // Official spelling, e.g. "PEG-40 Hydrogenated Castor Oil".
    inciName: text("inci_name").notNull(),
    commonName: text("common_name"),
    description: text("description").notNull(),
    // Values are checked by the seed's Zod enum; $type only narrows the TS type.
    functions: text("functions")
      .array()
      .notNull()
      .default([])
      .$type<IngredientFunction[]>(),
    // DB: RESTRICT blocks deleting a class that is in use. SET NULL would quietly
    // turn retinol into a non-active, and the routine check would miss conflicts.
    activeClassId: integer("active_class_id")
      .$type<ActiveClassId>()
      .references(() => activeClasses.id, { onDelete: "restrict" }),
    isFragrance: boolean("is_fragrance").notNull().default(false),
    isPotentialIrritant: boolean("is_potential_irritant")
      .notNull()
      .default(false),
    cosingRef: text("cosing_ref"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    // DB: $onUpdate runs in Drizzle, not in Postgres: raw SQL must set it itself.
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    // DB: an index on an expression. "Retinol" and "RETINOL" count as duplicates,
    // while the column keeps the original spelling.
    uniqueIndex("ingredients_inci_name_lower_unique").on(
      sql`lower(${table.inciName})`,
    ),
    check(
      "ingredients_inci_name_trimmed",
      sql`${table.inciName} = btrim(${table.inciName})`,
    ),
  ],
);

// Every name an ingredient can be matched by, including its INCI and common names.
// UNIQUE(alias) guarantees that a name never points to two ingredients.
export const ingredientAliases = pgTable(
  "ingredient_aliases",
  {
    id: integer("id")
      .primaryKey()
      .generatedAlwaysAsIdentity()
      .$type<IngredientAliasId>(),
    ingredientId: integer("ingredient_id")
      .$type<IngredientId>()
      .notNull()
      .references(() => ingredients.id, { onDelete: "cascade" }),
    alias: text("alias").notNull().unique(),
    // The original spelling shown to users, e.g. "Aqua/Water" or "GHK-Cu".
    // No CHECK that ties alias to label: normalizeIngredientName also collapses
    // inner spaces, which lower(btrim(label)) cannot express, so such a CHECK
    // would reject correct rows. The seed derives alias from label (tested).
    label: text("label").notNull(),
  },
  (table) => [
    check(
      "ingredient_aliases_alias_normalized",
      sql`${table.alias} = lower(btrim(${table.alias}))`,
    ),
    // DB: a GIN index over the trigrams (3-character pieces) of each alias.
    // It serves the encyclopedia search: LIKE '%…%' and the <<% similarity
    // operator, which a B-tree such as the UNIQUE index above cannot serve.
    // Created in a plain migration, which Drizzle runs in a transaction and
    // which blocks writes to the table while it builds: fine for a few hundred
    // rows. On a large production table it would be built with
    // CREATE INDEX CONCURRENTLY, in a migration of its own outside a transaction.
    index("ingredient_aliases_alias_trgm_idx").using(
      "gin",
      table.alias.op("gin_trgm_ops"),
    ),
  ],
);

// DB: relations add nothing to the database (the foreign keys above do that).
// They tell db.query how to load nested data, e.g. with: { activeClass: true }.
export const ingredientsRelations = relations(ingredients, ({ one, many }) => ({
  activeClass: one(activeClasses, {
    fields: [ingredients.activeClassId],
    references: [activeClasses.id],
  }),
  aliases: many(ingredientAliases),
}));

export const ingredientAliasesRelations = relations(
  ingredientAliases,
  ({ one }) => ({
    ingredient: one(ingredients, {
      fields: [ingredientAliases.ingredientId],
      references: [ingredients.id],
    }),
  }),
);

export type ActiveClass = typeof activeClasses.$inferSelect;
export type NewActiveClass = typeof activeClasses.$inferInsert;
export type Ingredient = typeof ingredients.$inferSelect;
export type NewIngredient = typeof ingredients.$inferInsert;
export type IngredientAlias = typeof ingredientAliases.$inferSelect;
export type NewIngredientAlias = typeof ingredientAliases.$inferInsert;
