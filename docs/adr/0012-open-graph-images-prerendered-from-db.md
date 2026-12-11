# 0012: Open Graph images for ingredient pages, prerendered from the database

Status: Accepted · Date: 2026-12-11

## Context

Shared links to `/ingredients/[slug]` should show a preview card with the ingredient name. The pages are already prerendered from the database at build time (ADR 0009). The images should be built the same way: from the same cached queries, at build time, with nothing generated on request. Social networks need absolute image URLs, and the project has no production domain yet. All user-facing text comes from `messages/en.json` (ADR 0008).

## Decision

- **An `opengraph-image.tsx` file next to the page**, rendered with `ImageResponse` (Satori + Resvg) at 1200×630. It uses the same `loadIngredient` as the page (slug check, cached query, `notFound()`), so an unknown or invalid slug returns `404` and produces no image. The page's `generateMetadata` sets `openGraph` **without** `images`: any `images` value overrides the file, and without one Next.js writes `og:image` (URL, width, height, type, alt) from the file convention.
- **The image route exports its own `generateStaticParams`** with the page's slugs. Next.js collects `generateStaticParams` for a Route Handler only from the route file itself, not from `page.tsx` in the same folder. `next build` lists all 40 images as `● (SSG)`.
- **Not `generateImageMetadata`.** It was the first choice, because it can return a different `alt` per ingredient and per locale. With it, the build prerendered no image at all:
  ```
  ├ ● /ingredients/[slug]/opengraph-image-5ftju9/[__metadata_id__]
  ```
  The route has no paths under it, and `prerender-manifest.json` lists none. The wrapper Next.js generates around the file defines `generateStaticParams` itself and returns only `__metadata_id__`. With `generateImageMetadata`, our file can't export `generateStaticParams` as well, because the wrapper re-exports every export of the file. So nothing supplies `slug`.
- **One `alt` for every ingredient**: `export const alt = messages.OgImage.alt` ("SkinLogic ingredient card"), imported from `messages/en.json`, not written as a literal. Next.js reads it from the module, not per request, so it can't contain the ingredient name. The page's `og:title` already carries the name.
- **Static TTF fonts in the repository** (`assets/fonts/`, Plus Jakarta Sans 500 and 700, ~126 KB each, with `OFL.txt`), read once at module scope. Satori accepts only ttf, otf and woff (no woff2) and doesn't pick weights from a variable font. `next/font` produces CSS and woff2 for the browser, not bytes for Satori. Fetching from Google Fonts during the build would make it depend on the network.
- **`SITE_URL` env variable** (http/https URL, default `http://localhost:3000`) sets `metadataBase` in the root layout, so relative URLs become absolute. The production domain will be set on Vercel. The root layout also sets `twitter.card: summary_large_image`, and Next.js fills `twitter:image` from the same file.
- **Colors as hex values** in `lib/og/colors.ts`, each marked with the `globals.css` token it mirrors, because Satori can't read CSS variables.

## Alternatives considered

- **`generateImageMetadata` with a translated, per-ingredient alt.** Correct for i18n and accessibility, but in Next.js 16.5 it stops the images from being prerendered per slug (see above).
- **`openGraph.images` set by hand in `generateMetadata`**, with a translated alt and a hand-written URL. Gives a per-ingredient alt, but the URL, size and type would be written by hand and would no longer follow the file.
- **A separate Route Handler (`app/og/[slug]/route.tsx`).** Same trade-off: full control, but all the `og:image*` tags by hand.
- **Generating images on request.** No build work, but each first request runs Satori and queries the database.

## Consequences

- **The image path has a hash suffix**: `/ingredients/retinol/opengraph-image-5ftju9`, and the HTML adds a cache-busting query (`?a31aa9284a6f8f50`). No code writes this URL by hand; Next.js generates it in the metadata. The suffix probably comes from the `(public)` route group, which this decision did not verify in the Next.js source.
- **Second locale.** A module-level `alt` can't follow the locale. Adding a locale means moving the alt to `generateImageMetadata` (if a later Next.js version prerenders it per slug) or to hand-written `openGraph.images`. Until then, the alt is the English string.
- **`next build` renders 40 more files**, and still needs the seeded database (ADR 0009).
- **The OG colors are a second copy of the theme.** Changing a token in `globals.css` means changing `OG_COLORS` too.
- **`SITE_URL` must be set in production.** Without it, previews link to `localhost`. It has a default, so a missing value doesn't fail the build.
- **Font size depends on name length** (`ogTitleFontSize`: 80/64/56 px). The longest seed name (28 characters) fits on one line. A 53-character test name wraps to two lines at 56 px. `lineClamp: 2` guards against longer names.
