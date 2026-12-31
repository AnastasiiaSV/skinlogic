import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { IngredientGroupBadge } from "@/components/ingredient-group-badge";
import type { ShelfProduct } from "@/lib/products/queries";

/**
 * A product on the shelf. The whole card links to the product page.
 *
 * Facts only: counts and active classes, never a conflict or a rating, so
 * no severity colors and nothing that reads as "safe".
 */
export async function ProductCard({ product }: { product: ShelfProduct }) {
  const t = await getTranslations("ShelfPage");
  const { id, name, brand, summary } = product;

  return (
    // h-full: cards in one grid row stretch to the tallest, so their borders
    // line up. Hover darkens the border, not the fill: bg-muted is the same
    // color as the group badges, which would vanish into it.
    <Link
      href={`/shelf/${id}`}
      className="flex h-full flex-col gap-3 rounded-xl border bg-card p-4 hover:border-input"
    >
      <span className="flex flex-col gap-0.5">
        {/* wrap-anywhere, not wrap-break-word: a grid track and a flex item
            are both sized from min-content, which only `anywhere` lowers, so
            one long word wraps instead of widening the card. */}
        <span className="text-body font-medium wrap-anywhere">{name}</span>
        {brand !== null && (
          <span className="text-caption wrap-anywhere text-muted-foreground">
            {brand}
          </span>
        )}
      </span>
      {summary.activeClasses.length > 0 && (
        <span className="flex flex-wrap gap-1.5">
          {summary.activeClasses.map((activeClass) => (
            <IngredientGroupBadge
              key={activeClass}
              group={{ kind: "activeClass", name: activeClass }}
            />
          ))}
        </span>
      )}
      {/* mt-auto: the summary sits at the bottom, level across a row. */}
      <span className="mt-auto text-caption text-muted-foreground">
        {summary.noDataCount > 0
          ? t("cardSummaryWithNoData", {
              count: summary.ingredientCount,
              noDataCount: summary.noDataCount,
            })
          : t("cardSummary", { count: summary.ingredientCount })}
      </span>
    </Link>
  );
}
