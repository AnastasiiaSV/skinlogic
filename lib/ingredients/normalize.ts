/**
 * The form in which ingredient names are stored in ingredient_aliases and compared.
 * Must satisfy the CHECK on that table: lowercase, no spaces around the name.
 */
export function normalizeIngredientName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}
