import "server-only";

import { and, eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

import type { ProductId, UserId } from "@/lib/db/ids";
import type * as schema from "@/lib/db/schema";
import { products } from "@/lib/db/schema";

/** Anything that can run a Drizzle delete: the db itself or a transaction. */
type DeleteExecutor = Pick<NodePgDatabase<typeof schema>, "delete">;

/**
 * Deletes one of the user's products. True if a row was deleted; false if
 * there was no such product, it was already deleted, or it belongs to someone
 * else. The caller can't tell those apart, and doesn't need to.
 *
 * DB: one statement. The owner check is part of the WHERE, so there is no
 * SELECT first and no window between checking and deleting. The composition
 * and the routine steps go with the product: their foreign keys are
 * ON DELETE CASCADE.
 */
export async function deleteOwnedProduct(
  executor: DeleteExecutor,
  userId: UserId,
  productId: ProductId,
): Promise<boolean> {
  const deleted = await executor
    .delete(products)
    .where(and(eq(products.id, productId), eq(products.userId, userId)))
    .returning({ id: products.id });

  return deleted.length > 0;
}
