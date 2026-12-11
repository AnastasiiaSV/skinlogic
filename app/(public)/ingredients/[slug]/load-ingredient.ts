import "server-only";

import { notFound } from "next/navigation";

import { getIngredientPage } from "@/lib/ingredients/queries";
import { isValidSlug } from "@/lib/ingredients/slug";

/**
 * The ingredient for a URL slug, or a 404. Shared by the page, its metadata and
 * its Open Graph image; the query is cached, so all three cost one DB call.
 */
export async function loadIngredient(slug: string) {
  // Next.js: notFound() throws; Next renders the nearest not-found.tsx instead
  // (in a route handler, such as the OG image, it answers with a plain 404).
  // An invalid slug never reaches the database.
  if (!isValidSlug(slug)) {
    notFound();
  }

  const ingredient = await getIngredientPage(slug);
  if (ingredient === null) {
    notFound();
  }
  return ingredient;
}
