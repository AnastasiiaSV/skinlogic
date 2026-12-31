import { MAX_NAMES } from "@/lib/ingredients/limits";
import { parseNameInput, tidyText } from "@/lib/ingredients/list-input";
import { normalizeIngredientName } from "@/lib/ingredients/normalize";

import { MAX_BRAND_LENGTH, MAX_PRODUCT_NAME_LENGTH } from "./limits";

// Validation of a product the scan page asks to save: its name, brand and the
// ingredient names confirmed in review. Pure, so the Server Action only adds
// the session check and the database work.

// i18n: errors are codes, and the page turns them into text with t().
export type ProductErrorCode =
  | "productNameEmpty"
  | "productNameTooLong"
  | "brandTooLong"
  | "listEmpty"
  // Anything else wrong with the ingredient names. The review step never
  // sends such a list, so the page needs no specific text for each case.
  | "listInvalid";

export interface ProductInput {
  name: string;
  brand: string | null;
  /** Ingredient names in label order, in the user's spelling. */
  labels: string[];
}

export type ProductInputResult =
  { ok: true; product: ProductInput } | { ok: false; error: ProductErrorCode };

// Letters or digits in any script: "Сироватка" and "5%" are names, "—" is not.
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;

/**
 * Checks a product sent by the client. Only name, brand and labels are read:
 * anything else in the value (a user id, ingredient ids, a hash) is ignored,
 * because the server works those out itself.
 *
 * Checked in code rather than in a schema, so the order of the errors is the
 * order of these lines.
 */
export function parseProductInput(value: unknown): ProductInputResult {
  const fields = isRecord(value) ? value : {};

  // Not a string counts as empty, as for the ingredient fields.
  const name = typeof fields.name === "string" ? tidyText(fields.name) : "";
  if (!LETTER_OR_DIGIT.test(name)) {
    return { ok: false, error: "productNameEmpty" };
  }
  if (name.length > MAX_PRODUCT_NAME_LENGTH) {
    return { ok: false, error: "productNameTooLong" };
  }

  // The brand is optional: missing, empty or not a string means no brand.
  const brand =
    typeof fields.brand === "string" ? tidyText(fields.brand) || null : null;
  if (brand !== null && brand.length > MAX_BRAND_LENGTH) {
    return { ok: false, error: "brandTooLong" };
  }

  const labels = parseLabels(fields.labels);
  if (typeof labels === "string") {
    return { ok: false, error: labels };
  }

  return { ok: true, product: { name, brand, labels } };
}

function parseLabels(value: unknown): string[] | "listEmpty" | "listInvalid" {
  if (!Array.isArray(value)) {
    return "listInvalid";
  }
  if (value.length === 0) {
    return "listEmpty";
  }
  // Before looking at the elements: an oversized array is rejected without
  // validating each of its names.
  if (value.length > MAX_NAMES) {
    return "listInvalid";
  }

  const labels: string[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    const parsed = parseNameInput(item);
    if (!parsed.ok) {
      return "listInvalid";
    }
    // The same rule as the list parser and the review step: names that
    // normalize alike ("Retinol", "retinol*") are one name written twice.
    // Different names of one ingredient ("Aqua", "Water") are allowed.
    const normalized = normalizeIngredientName(parsed.label);
    if (seen.has(normalized)) {
      return "listInvalid";
    }
    seen.add(normalized);
    labels.push(parsed.label);
  }
  return labels;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
