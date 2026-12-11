/**
 * Theme colors for generated images. Satori (the renderer behind ImageResponse)
 * can't read CSS variables, so the values are copied here. Keep each one in
 * sync with the globals.css token named next to it.
 */
export const OG_COLORS = {
  background: "#fbf9f4", // --background
  foreground: "#26302b", // --foreground
  primary: "#3b735a", // --primary
  mutedForeground: "#666c64", // --muted-foreground
  secondary: "#f2eee6", // --secondary
  secondaryForeground: "#26302b", // --secondary-foreground
  border: "#ece6da", // --border
} as const;
