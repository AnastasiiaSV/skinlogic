import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";

import type { ImageResponse } from "next/og";

// Next.js: read once when the module is first loaded, not on every image
// request: the files never change. process.cwd() is the project root at build
// and at `next start`; Next traces readFile(join(process.cwd(), …)) calls and
// ships the files with the server output.
//
// Static TTFs, one per weight: Satori reads only ttf/otf/woff (not woff2) and
// doesn't pick weights from a variable font.
const [bold, medium] = await Promise.all([
  readFile(join(process.cwd(), "assets/fonts/PlusJakartaSans-Bold.ttf")),
  readFile(join(process.cwd(), "assets/fonts/PlusJakartaSans-Medium.ttf")),
]);

// next/og exports no name for its options type, so take it from the constructor.
type ImageResponseFonts = NonNullable<
  NonNullable<ConstructorParameters<typeof ImageResponse>[1]>["fonts"]
>;

const family = "Plus Jakarta Sans";

/** Fonts for ImageResponse. Use fontWeight 500 or 700 in the image's styles. */
export const OG_FONTS: ImageResponseFonts = [
  { name: family, data: bold, weight: 700, style: "normal" },
  { name: family, data: medium, weight: 500, style: "normal" },
];
