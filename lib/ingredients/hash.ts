// Server-only: node:crypto is not available in the browser bundle.
import { createHash } from "node:crypto";

import { normalizeIngredientName } from "./normalize";

// Part of every hash. Bump it whenever normalizeIngredientName changes how
// names are normalized: the same label would hash differently, and the version
// keeps old and new hashes from being compared as if they were one format.
// Still v1 after the dash and Unicode changes: no product had been saved yet.
const INGREDIENTS_HASH_VERSION = "v1";

/**
 * products.ingredients_hash: SHA-256 (lowercase hex) of the version and the
 * normalized names in label order, one per line.
 *
 * Names are hashed in the order given, never sorted: on a label it reflects
 * concentration. Duplicates are not dropped here; cleaning the list is the
 * parser's job.
 */
export function hashIngredients(labels: readonly string[]): string {
  const lines = [
    INGREDIENTS_HASH_VERSION,
    ...labels.map(normalizeIngredientName),
  ];

  return createHash("sha256").update(lines.join("\n")).digest("hex");
}
