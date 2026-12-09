import { normalizeIngredientName } from "./normalize";

interface IngredientNames {
  inciName: string;
  commonName: string | null;
}

/** The name shown in headings and lists: the common name if there is one. */
export function displayName({ inciName, commonName }: IngredientNames): string {
  return commonName ?? inciName;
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
