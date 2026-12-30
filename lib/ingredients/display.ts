import { normalizeIngredientName } from "./normalize";

export interface IngredientNames {
  inciName: string;
  commonName: string | null;
}

/** The name shown in headings and lists: the common name if there is one. */
export function displayName({ inciName, commonName }: IngredientNames): string {
  return commonName ?? inciName;
}

/**
 * True when the label spells out the ingredient's INCI or common name, so
 * review can show the label alone. "Eau" or "Retinol 0,3%" are matched by
 * other rules, and review then also says what they were matched to.
 */
export function isNamedOnLabel(label: string, names: IngredientNames): boolean {
  const normalized = normalizeIngredientName(label);
  return (
    normalized === normalizeIngredientName(names.inciName) ||
    (names.commonName !== null &&
      normalized === normalizeIngredientName(names.commonName))
  );
}

/**
 * Spellings worth listing under "Also appears on labels as": every alias except
 * the INCI and common names, which the page already shows. Keeps the input order.
 */
export function labelsSeenOnPackaging(
  aliases: readonly { label: string; alias: string }[],
  names: IngredientNames,
): string[] {
  const shown = new Set([normalizeIngredientName(names.inciName)]);
  if (names.commonName !== null) {
    shown.add(normalizeIngredientName(names.commonName));
  }

  return aliases
    .filter(({ alias }) => !shown.has(alias))
    .map(({ label }) => label);
}

/**
 * The one group an ingredient is filed under, as a code for the UI to label.
 * An active class wins over the fragrance and irritant flags: it is the most
 * specific thing we know about the ingredient.
 */
export type IngredientGroup =
  | { kind: "activeClass"; name: string }
  | { kind: "fragrance" }
  | { kind: "potentialIrritant" };

interface IngredientGroupSource {
  activeClass: { name: string } | null;
  isFragrance: boolean;
  isPotentialIrritant: boolean;
}

export function ingredientGroup({
  activeClass,
  isFragrance,
  isPotentialIrritant,
}: IngredientGroupSource): IngredientGroup | null {
  if (activeClass !== null) {
    return { kind: "activeClass", name: activeClass.name };
  }
  if (isFragrance) {
    return { kind: "fragrance" };
  }
  if (isPotentialIrritant) {
    return { kind: "potentialIrritant" };
  }
  return null;
}
