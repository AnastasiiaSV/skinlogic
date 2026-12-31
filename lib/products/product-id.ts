import { z } from "zod";

import type { ProductId } from "@/lib/db/ids";

// The brand makes the parsed value a ProductId, so only a checked id can reach
// getProduct.
const productIdSchema = z.uuid().brand<"ProductId">();

/**
 * A product id from an untrusted value (a URL segment), or null.
 *
 * Checked before any query: Postgres rejects a malformed uuid with an error
 * (22P02) instead of returning no rows, so "abc" would become a 500, not a 404.
 */
export function parseProductId(value: unknown): ProductId | null {
  const result = productIdSchema.safeParse(value);
  return result.success ? result.data : null;
}
