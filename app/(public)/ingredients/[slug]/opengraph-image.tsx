import { ImageResponse } from "next/og";
import { getTranslations } from "next-intl/server";

import { displayName, ingredientGroup } from "@/lib/ingredients/display";
import { getIngredientSlugs } from "@/lib/ingredients/queries";
import { OG_COLORS } from "@/lib/og/colors";
import { OG_FONTS } from "@/lib/og/fonts";
import { ogTitleFontSize } from "@/lib/og/title-font-size";
import messages from "@/messages/en.json";

import { loadIngredient } from "./load-ingredient";

// Next.js: this file is a special Route Handler. Next serves the PNG it returns
// and adds og:image, og:image:width/height/type/alt to the <head> of the page
// in the same folder, so the page's generateMetadata doesn't list any images.

// Next.js: these three exports become og:image:alt, og:image:width/height and
// og:image:type. Next reads them from the module, not per request, so `alt` is
// one string for every ingredient. It comes from messages/en.json (not a
// literal) so all UI text stays in one place. With a second locale, a static
// export can't follow the locale: alt then has to move to
// generateImageMetadata, which currently stops these images from being
// prerendered per slug (see ADR 0012).
export const alt = messages.OgImage.alt;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Next.js: the same slugs as page.tsx. A route handler doesn't see the page's
// generateStaticParams, so without this export every image would be generated
// on its first request instead of at build time.
export async function generateStaticParams() {
  const slugs = await getIngredientSlugs();
  return slugs.map((slug) => ({ slug }));
}

export default async function Image({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  // Unknown or invalid slug: notFound() → 404, and no image is generated.
  const ingredient = await loadIngredient(slug);

  // i18n: works here as in a Server Component. Our request config returns a
  // constant locale and doesn't read the request, so no locale argument.
  const [tShell, tOg, tNames, tGroup] = await Promise.all([
    getTranslations("Shell"),
    getTranslations("OgImage"),
    getTranslations("IngredientNames"),
    getTranslations("IngredientGroup"),
  ]);

  const name = displayName(ingredient);
  const group = ingredientGroup(ingredient);
  // Same label as IngredientGroupBadge on the page.
  const groupLabel =
    group === null
      ? null
      : group.kind === "activeClass"
        ? group.name
        : tGroup(group.kind);

  // Next.js: ImageResponse renders JSX with Satori, not a browser. Only inline
  // styles and flexbox; every element with more than one child needs
  // display: flex. Units are image pixels.
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 72,
        backgroundColor: OG_COLORS.background,
        fontFamily: "Plus Jakarta Sans",
      }}
    >
      <div style={{ fontSize: 36, fontWeight: 500, color: OG_COLORS.primary }}>
        {tShell("brand")}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        <div
          style={{
            fontSize: ogTitleFontSize(name),
            fontWeight: 700,
            lineHeight: 1.1,
            color: OG_COLORS.foreground,
            // Safety net: a name longer than the seed has today is cut with
            // an ellipsis instead of pushing the rest off the card.
            lineClamp: 2,
          }}
        >
          {name}
        </div>
        {ingredient.commonName !== null && (
          <div
            style={{
              fontSize: 32,
              fontWeight: 500,
              color: OG_COLORS.mutedForeground,
            }}
          >
            {tNames("inciName", { name: ingredient.inciName })}
          </div>
        )}
        {groupLabel !== null && (
          <div style={{ display: "flex" }}>
            <div
              style={{
                // The page badge scaled up ~2×: 13px → 28px text, 4px → 9px radius.
                fontSize: 28,
                fontWeight: 500,
                padding: "6px 18px",
                borderRadius: 9,
                backgroundColor: OG_COLORS.secondary,
                color: OG_COLORS.secondaryForeground,
              }}
            >
              {groupLabel}
            </div>
          </div>
        )}
      </div>

      <div
        style={{
          display: "flex",
          paddingTop: 24,
          borderTop: `2px solid ${OG_COLORS.border}`,
          fontSize: 28,
          fontWeight: 500,
          color: OG_COLORS.mutedForeground,
        }}
      >
        {tOg("tagline")}
      </div>
    </div>,
    { ...size, fonts: OG_FONTS },
  );
}
