import { useTranslations } from "next-intl";

import { IngredientGroupBadge } from "@/components/ingredient-group-badge";
import { NoDataBadge } from "@/components/no-data-badge";
import type { IngredientMatch } from "@/lib/ingredients/match-query";

interface ReviewRowProps {
  position: number;
  item: IngredientMatch;
}

/** One name from the label, with what it was matched to. */
export function ReviewRow({ position, item }: ReviewRowProps) {
  const t = useTranslations("ScanPage.review");
  const { label, ingredient } = item;

  return (
    <li className="flex gap-3 px-4 py-3">
      <span className="min-w-6 pt-0.5 text-caption text-muted-foreground tabular-nums">
        {position}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex items-start justify-between gap-3">
          {/* Long names wrap rather than being cut: the whole name is what the
              user checks against the label. */}
          <span className="min-w-0 text-body font-medium wrap-break-word">
            {label}
          </span>
          {ingredient === null ? (
            <NoDataBadge />
          ) : (
            ingredient.group !== null && (
              <IngredientGroupBadge group={ingredient.group} />
            )
          )}
        </div>
        {ingredient === null ? (
          <p className="text-caption text-muted-foreground">
            {t("noDataHint")}
          </p>
        ) : (
          !ingredient.isNamedOnLabel && (
            <p className="text-caption text-muted-foreground">
              {t("matchedTo", { name: ingredient.name })}
            </p>
          )
        )}
      </div>
    </li>
  );
}
