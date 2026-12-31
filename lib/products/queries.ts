import "server-only";

import { and, asc, desc, eq } from "drizzle-orm";
import { cache } from "react";

import { db } from "@/lib/db";
import type { ProductId, UserId } from "@/lib/db/ids";
import { products } from "@/lib/db/schema";

export interface ShelfProduct {
  id: ProductId;
  name: string;
  brand: string | null;
}

/**
 * The user's products, newest first. The caller passes the signed-in user's
 * id from the session; the WHERE on user_id is what keeps other users'
 * products out.
 *
 * Not cached on the server, like all per-user data (ADR 0019): after a
 * mutation the page calls refresh() and this query runs again.
 */
export async function getShelfProducts(
  userId: UserId,
): Promise<ShelfProduct[]> {
  // DB: served by products_user_id_created_at_idx (user_id, created_at DESC
  // NULLS FIRST). ORDER BY … DESC means NULLS FIRST, so the rows come out of
  // the index already in this order, with no sort step.
  return db
    .select({ id: products.id, name: products.name, brand: products.brand })
    .from(products)
    .where(eq(products.userId, userId))
    .orderBy(desc(products.createdAt));
}

/**
 * One of the user's products with its composition in label order, or null if
 * there is no such product or it belongs to someone else. Both cases look the
 * same to the caller, so a page cannot tell a stranger which ids exist.
 *
 * Next.js: cache() is React's per-render deduplication, not a cache between
 * requests (per-user data is never cached on the server, ADR 0019). The page
 * and its generateMetadata both call this, and only the first call queries.
 * Arguments are compared with Object.is, which works for these two strings.
 */
export const getProduct = cache(
  async (userId: UserId, productId: ProductId) => {
    // DB: a relational query. Drizzle turns the nested `with` into one SQL
    // statement (lateral joins returning JSON): the product, its rows and each
    // row's ingredient and class arrive together, with no query per row (no N+1).
    // ORDER BY position is served by the primary key (product_id, position).
    const product = await db.query.products.findFirst({
      columns: { name: true, brand: true },
      // The user_id condition is the ownership check: without it any signed-in
      // user could open any product by its id.
      where: (table) => and(eq(table.id, productId), eq(table.userId, userId)),
      with: {
        ingredients: {
          columns: { position: true, label: true },
          orderBy: (row) => [asc(row.position)],
          with: {
            ingredient: {
              columns: {
                slug: true,
                inciName: true,
                commonName: true,
                description: true,
                functions: true,
                isFragrance: true,
                isPotentialIrritant: true,
              },
              with: { activeClass: { columns: { name: true } } },
            },
          },
        },
      },
    });

    return product ?? null;
  },
);

export type ProductDetails = NonNullable<
  Awaited<ReturnType<typeof getProduct>>
>;
