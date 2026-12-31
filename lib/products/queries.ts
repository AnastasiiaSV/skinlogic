import "server-only";

import { desc, eq } from "drizzle-orm";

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
 * Not cached for now: whether and how to cache per-user data is a separate
 * decision.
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
