import { relations, sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import type { IngredientFunction } from "@/lib/ingredients/functions";

// Relative on purpose: drizzle-kit loads this file itself, and the "@/" alias
// has only been used here in type imports, which are erased before it runs.
import { TIMES_OF_DAY } from "../routine/time-of-day";
import { users } from "./auth-schema";
import type {
  ActiveClassId,
  IngredientAliasId,
  IngredientId,
  ProductId,
  UserId,
} from "./ids";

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

// A product on a user's shelf: one scanned (and reviewed) label.
export const products = pgTable(
  "products",
  {
    // DB: user data gets a uuid, not an identity integer: ids show up in URLs
    // (/shelf/[id]), and a random uuid reveals neither how many products exist
    // nor a neighbour's id to guess.
    id: uuid("id")
      .primaryKey()
      .default(sql`pg_catalog.gen_random_uuid()`)
      .$type<ProductId>(),
    userId: uuid("user_id")
      .notNull()
      .$type<UserId>()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    brand: text("brand"),
    // SHA-256 (64 hex chars) of "v1\n" followed by the label's ingredient names
    // in label order, each passed through normalizeIngredientName, joined with
    // "\n". Computed in code (lib/ingredients), not by Postgres.
    // - Order matters: on a label it reflects concentration.
    // - Names, not ids: a "No data" ingredient has no id, and the hash must not
    //   change when the seed learns new ingredients.
    // - The "v1" prefix changes whenever normalization changes.
    // Used as the AI analysis cache key and for a soft duplicate-product hint.
    ingredientsHash: text("ingredients_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    check(
      "products_name_trimmed",
      sql`${table.name} = btrim(${table.name}) and ${table.name} <> ''`,
    ),
    check(
      "products_brand_trimmed",
      sql`${table.brand} is null or (${table.brand} = btrim(${table.brand}) and ${table.brand} <> '')`,
    ),
    check(
      "products_ingredients_hash_format",
      sql`${table.ingredientsHash} ~ '^[0-9a-f]{64}$'`,
    ),
    // Serves the shelf list (newest first) and the cascade from users.
    // DB: nullsFirst() matters although created_at is NOT NULL. drizzle-kit
    // writes a bare desc() as DESC NULLS LAST, while ORDER BY … DESC means
    // NULLS FIRST; the planner does not use NOT NULL to reconcile the two,
    // so the shelf query would find rows by the index and then sort them again.
    index("products_user_id_created_at_idx").on(
      table.userId,
      table.createdAt.desc().nullsFirst(),
    ),
    // DB: constrains nothing by itself (id is already unique). It exists as the
    // target of routine_items' composite foreign key: Postgres only lets a
    // foreign key point at columns covered by a unique constraint.
    unique("products_user_id_id_unique").on(table.userId, table.id),
    // No unique name or hash: two products with the same composition are
    // legitimate. A duplicate composition becomes a soft hint in the UI.
  ],
);

// A product's composition, one row per name on the label, in label order.
export const productIngredients = pgTable(
  "product_ingredients",
  {
    productId: uuid("product_id")
      .notNull()
      .$type<ProductId>()
      .references(() => products.id, { onDelete: "cascade" }),
    // Position on the label, from 1.
    position: smallint("position").notNull(),
    // The name as the user confirmed it in review: the spelling to show, like
    // ingredient_aliases.label. No normalized column: normalizeIngredientName
    // derives it from label whenever needed.
    label: text("label").notNull(),
    // null = "No data": the name is not in our database. The row is kept and
    // shown, but not checked; label is all we know about the ingredient.
    // The link is stored rather than re-matched by name on read: in review the
    // user can link an unknown name to an ingredient ("Did you mean … → Use"),
    // and matching names again cannot reproduce that human decision.
    // DB: RESTRICT, not SET NULL or CASCADE. The seed never deletes ingredients
    // (see warnAboutLeftovers in seed/index.ts), so a delete is a manual act,
    // and RESTRICT forces dealing with the products first. SET NULL would
    // silently turn e.g. retinol in a user's product into "No data", and the
    // routine check would miss a conflict (same reasoning as active_class_id).
    // CASCADE would delete rows from someone's composition.
    ingredientId: integer("ingredient_id")
      .$type<IngredientId>()
      .references(() => ingredients.id, { onDelete: "restrict" }),
  },
  (table) => [
    // DB: a composite primary key. A row is identified by its product and its
    // place on the label, so no surrogate id is needed, and the PK index
    // returns a composition already in label order.
    primaryKey({ columns: [table.productId, table.position] }),
    check("product_ingredients_position_positive", sql`${table.position} > 0`),
    check(
      "product_ingredients_label_trimmed",
      sql`${table.label} = btrim(${table.label}) and ${table.label} <> ''`,
    ),
    // DB: Postgres does not index foreign keys by itself. Without this, the
    // RESTRICT check on deleting an ingredient and "which products contain X"
    // would read the whole table.
    index("product_ingredients_ingredient_id_idx").on(table.ingredientId),
    // No unique (product_id, ingredient_id): different label names can lead to
    // one ingredient ("Aqua" and "Water"), and the composition stays as it is
    // on the label. Exact repeats of one name are removed by parsing (task 14).
  ],
);

// One step of a user's AM or PM routine.
export const routineItems = pgTable(
  "routine_items",
  {
    // Redundant with the product's owner on purpose: the unique step order is
    // per user and slot (task 13b), so the owner has to be a column here. The
    // composite foreign key below keeps it equal to the product's owner, so
    // the database refuses to put someone else's product into a routine.
    userId: uuid("user_id").notNull().$type<UserId>(),
    // Deleting a product removes its routine steps (CASCADE). Gaps in position
    // after that are fine: it is a sort key, not a step number to display.
    productId: uuid("product_id").notNull().$type<ProductId>(),
    // DB: text + CHECK instead of a Postgres enum. A new value is an ordinary
    // migration that replaces the CHECK; changing an enum type is harder.
    // { enum } only narrows the TypeScript type.
    timeOfDay: text("time_of_day", { enum: TIMES_OF_DAY }).notNull(),
    // Order of application within the slot.
    position: smallint("position").notNull(),
  },
  (table) => [
    // A product can be in both AM and PM, but not twice in one slot.
    primaryKey({ columns: [table.productId, table.timeOfDay] }),
    // DB: a composite foreign key. (user_id, product_id) must exist together
    // in products, so the routine's owner is the product's owner. No separate
    // FK to users: users → products → routine_items already cascades.
    foreignKey({
      columns: [table.userId, table.productId],
      foreignColumns: [products.userId, products.id],
      name: "routine_items_product_fk",
    }).onDelete("cascade"),
    // Built from TIMES_OF_DAY so the values are not repeated by hand. sql.raw
    // writes literals: a plain ${value} would become a $1 parameter, and
    // drizzle-kit would put "in ($1, $2)" into the migration, which fails.
    // Safe because the values are our constant, never user input.
    check(
      "routine_items_time_of_day_valid",
      sql`${table.timeOfDay} in (${sql.join(
        TIMES_OF_DAY.map((value) => sql.raw(`'${value}'`)),
        sql`, `,
      )})`,
    ),
    check("routine_items_position_positive", sql`${table.position} > 0`),
    // DB: unique step order per slot, routine_items_slot_position_unique on
    // (user_id, time_of_day, position), is added by migration 0006, not here.
    // It is DEFERRABLE INITIALLY IMMEDIATE: uniqueness is checked at the end of
    // each statement, not after each row, so moving a step up or down swaps two
    // positions in one UPDATE. Drizzle cannot express DEFERRABLE, so drizzle-kit
    // does not see this constraint: changing user_id, time_of_day or position
    // needs a new custom migration that updates it by hand. Its index also
    // serves reading a user's routine in step order.
  ],
);

// DB: thanks to these relations, the shelf, a product card and a routine with
// its actives load in one query through db.query … with, without N+1: Drizzle
// builds a single SQL statement with left join lateral … json_agg.
export const productsRelations = relations(products, ({ many }) => ({
  ingredients: many(productIngredients),
  routineItems: many(routineItems),
}));

export const productIngredientsRelations = relations(
  productIngredients,
  ({ one }) => ({
    product: one(products, {
      fields: [productIngredients.productId],
      references: [products.id],
    }),
    ingredient: one(ingredients, {
      fields: [productIngredients.ingredientId],
      references: [ingredients.id],
    }),
  }),
);

export const routineItemsRelations = relations(routineItems, ({ one }) => ({
  product: one(products, {
    fields: [routineItems.productId],
    references: [products.id],
  }),
}));

export type ActiveClass = typeof activeClasses.$inferSelect;
export type NewActiveClass = typeof activeClasses.$inferInsert;
export type Ingredient = typeof ingredients.$inferSelect;
export type NewIngredient = typeof ingredients.$inferInsert;
export type IngredientAlias = typeof ingredientAliases.$inferSelect;
export type NewIngredientAlias = typeof ingredientAliases.$inferInsert;
export type Product = typeof products.$inferSelect;
export type NewProduct = typeof products.$inferInsert;
export type ProductIngredient = typeof productIngredients.$inferSelect;
export type NewProductIngredient = typeof productIngredients.$inferInsert;
export type RoutineItem = typeof routineItems.$inferSelect;
export type NewRoutineItem = typeof routineItems.$inferInsert;
