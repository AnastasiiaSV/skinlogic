/**
 * Font size (px) for the ingredient name on a 1200×630 card. Longer names get
 * smaller type so they fit in two lines next to the other card content.
 */
export function ogTitleFontSize(name: string): number {
  if (name.length <= 20) {
    return 80;
  }
  if (name.length <= 32) {
    return 64;
  }
  return 56;
}
