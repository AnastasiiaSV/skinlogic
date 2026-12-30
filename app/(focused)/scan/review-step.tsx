import { useTranslations } from "next-intl";

import type { IngredientMatch } from "@/lib/ingredients/match-query";

import { ReviewRow } from "./review-row";

interface ReviewStepProps {
  items: readonly IngredientMatch[];
  disclaimer: string;
}

/** Step 2: the list as matched, read-only for now. */
export function ReviewStep({ items, disclaimer }: ReviewStepProps) {
  const t = useTranslations("ScanPage.review");
  const noDataCount = items.filter((item) => item.ingredient === null).length;

  return (
    <div className="mx-auto flex w-full max-w-160 flex-col gap-4 px-page py-6">
      <p className="text-body">
        {t("found", { count: items.length })}
        {noDataCount > 0 && <> {t("noDataCount", { count: noDataCount })}</>}
      </p>
      <section className="flex flex-col gap-2">
        <h2 className="text-body font-semibold">{t("listTitle")}</h2>
        <ol className="divide-y rounded-xl border bg-card">
          {items.map((item, index) => (
            // The index is part of the key: the parser drops repeats, but
            // rows edited in review (task 15c) may repeat a label.
            <ReviewRow
              key={`${index}-${item.label}`}
              position={index + 1}
              item={item}
            />
          ))}
        </ol>
      </section>
      <p className="text-caption text-muted-foreground">{disclaimer}</p>
    </div>
  );
}
