/** Kebab-case slug, e.g. "ascorbic-acid". Shared by the seed and the ingredient page. */
export const slugPattern = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function isValidSlug(value: string): boolean {
  return slugPattern.test(value);
}
