import "server-only";

import { sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { z } from "zod";

import { db } from "@/lib/db";
import type { IngredientId, ProductId, UserId } from "@/lib/db/ids";
import type * as schema from "@/lib/db/schema";
import { hashIngredients } from "@/lib/ingredients/hash";
import { matchIngredients } from "@/lib/ingredients/match-query";

import type { ProductInput } from "./product-input";

/** Anything that runs a query: the db itself or a transaction (`tx`). */
type SqlExecutor = Pick<NodePgDatabase<typeof schema>, "execute">;

export interface NewProductData {
  userId: UserId;
  name: string;
  brand: string | null;
  ingredientsHash: string;
  /** In label order. ingredientId null means "No data". */
  ingredients: { label: string; ingredientId: IngredientId | null }[];
}

const insertedProductSchema = z.object({
  id: z.uuid().brand<"ProductId">(),
});

/**
 * Inserts a product and its whole composition: two statements, run by
 * whatever executor is given. Not atomic by itself; createProduct runs it
 * inside a transaction.
 */
export async function insertProduct(
  executor: SqlExecutor,
  data: NewProductData,
): Promise<ProductId> {
  const { rows } = await executor.execute(sql`
    insert into products (user_id, name, brand, ingredients_hash)
    values (${data.userId}, ${data.name}, ${data.brand}, ${data.ingredientsHash})
    returning id
  `);
  // DB: raw SQL comes back untyped, so the row is checked rather than cast.
  const productId = insertedProductSchema.parse(rows[0]).id;

  const labels = data.ingredients.map((item) => item.label);
  const ingredientIds = data.ingredients.map((item) => item.ingredientId);

  // DB: the whole composition in one INSERT … SELECT, not one INSERT per name:
  // a 40-name label is one round trip instead of 40. unnest() turns the two
  // arrays into rows, pairing their elements by index. WITH ORDINALITY adds
  // each row's number, from 1, which becomes the position: the database does
  // not guarantee a composition is numbered 1…n, so this query does.
  //
  // sql.param() sends each array as one parameter, which node-postgres turns
  // into an array literal ('{"Aqua","Parfum \"Rose, Oud\""}'). A plain
  // ${labels} would be spread by Drizzle into ($1, $2, …), a row of values,
  // and the query would fail with "cannot cast type record to text[]".
  await executor.execute(sql`
    insert into product_ingredients (product_id, position, label, ingredient_id)
    select ${productId}, item.position, item.label, item.ingredient_id
    from unnest(
      ${sql.param(labels)}::text[],
      ${sql.param(ingredientIds)}::integer[]
    ) with ordinality as item(label, ingredient_id, position)
  `);

  return productId;
}

/**
 * Saves a validated product to the user's shelf. The ingredient links and the
 * hash are worked out here from the names; the client sends only the names.
 */
export async function createProduct(
  userId: UserId,
  product: ProductInput,
): Promise<ProductId> {
  // Before the transaction, so it stays short: these read only the public
  // ingredient reference and compute in memory.
  const matches = await matchIngredients(product.labels);
  const ingredientsHash = hashIngredients(product.labels);

  // DB: a transaction makes the two INSERTs all or nothing. Without it, a
  // failed composition insert would leave a product with no ingredients on
  // the shelf. db.transaction sends BEGIN, runs the callback on one pooled
  // connection, and sends COMMIT, or ROLLBACK if the callback throws.
  return db.transaction((tx) =>
    insertProduct(tx, {
      userId,
      name: product.name,
      brand: product.brand,
      ingredientsHash,
      ingredients: matches.map((match) => ({
        label: match.label,
        ingredientId: match.ingredient?.id ?? null,
      })),
    }),
  );
}
