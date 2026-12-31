import { CircleHelp } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { IngredientGroupBadge } from "@/components/ingredient-group-badge";
import {
  displayName,
  ingredientGroup,
  isNamedOnLabel,
} from "@/lib/ingredients/display";
import type { CompositionGroup } from "@/lib/products/composition-groups";
import type { ProductDetails } from "@/lib/products/queries";
import { cn } from "@/lib/utils";

type CompositionItem = ProductDetails["ingredients"][number];

/**
 * One section of the composition. A section is a way to read the label, not a
 * finding: neutral colors everywhere, and "No data" uses its own tokens.
 */
export async function CompositionSection({
  group,
}: {
  group: CompositionGroup<CompositionItem>;
}) {
  const t = await getTranslations("ProductPage");
  const isNoData = group.code === "noData";
  const headingId = `group-${group.code}`;

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 id={headingId} className="flex items-center gap-2 text-section">
          {isNoData && (
            <CircleHelp aria-hidden className="size-5 shrink-0 text-no-data" />
          )}
          {t(`groups.${group.code}`)}
        </h2>
        {isNoData && (
          <p className="text-body text-muted-foreground">{t("noDataHint")}</p>
        )}
      </div>
      <ul
        className={cn(
          "divide-y rounded-xl border",
          isNoData
            ? "divide-no-data-border border-dashed border-no-data-border bg-no-data-surface"
            : "bg-card",
        )}
      >
        {group.rows.map((item) => (
          <CompositionRow key={item.position} item={item} />
        ))}
      </ul>
    </section>
  );
}

async function CompositionRow({ item }: { item: CompositionItem }) {
  const t = await getTranslations("ProductPage");
  const { position, label, ingredient } = item;
  const group = ingredient === null ? null : ingredientGroup(ingredient);

  return (
    <li className="flex gap-3 px-4 py-3">
      <span className="w-7 shrink-0 text-body text-muted-foreground tabular-nums">
        {t("position", { position })}
      </span>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {/* wrap-anywhere, not wrap-break-word: this span is a flex item, and
              only `anywhere` lowers its min-content width, so one long word
              can shrink to the row instead of overflowing it. */}
          <span className="text-body font-medium wrap-anywhere">{label}</span>
          {/* Only actives get a badge: in the other sections it would repeat
              the heading. */}
          {group?.kind === "activeClass" && (
            <IngredientGroupBadge group={group} />
          )}
        </div>
        {ingredient !== null && (
          <>
            {!isNamedOnLabel(label, ingredient) && (
              <p className="text-caption wrap-break-word text-muted-foreground">
                {t("matchedTo", { name: displayName(ingredient) })}
              </p>
            )}
            <p className="text-body">{ingredient.description}</p>
            <Link
              href={`/ingredients/${ingredient.slug}`}
              className="inline-flex min-h-11 items-center rounded-lg text-body wrap-break-word text-primary underline underline-offset-4"
            >
              {t("aboutIngredient", { name: displayName(ingredient) })}
            </Link>
          </>
        )}
      </div>
    </li>
  );
}
