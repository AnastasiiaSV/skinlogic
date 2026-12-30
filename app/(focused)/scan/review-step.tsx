import { useTranslations } from "next-intl";

import type { DraftRow } from "./draft";
import { ReviewRow } from "./review-row";

interface ReviewStepProps {
  rows: readonly DraftRow[];
  disclaimer: string;
}

/** Step 2: the list as matched, read-only for now. */
export function ReviewStep({ rows, disclaimer }: ReviewStepProps) {
  const t = useTranslations("ScanPage.review");
  const noDataCount = rows.filter((row) => row.item.ingredient === null).length;

  return (
    <div className="mx-auto flex w-full max-w-160 flex-col gap-4 px-page py-6">
      <p className="text-body">
        {t("found", { count: rows.length })}
        {noDataCount > 0 && <> {t("noDataCount", { count: noDataCount })}</>}
      </p>
      <section className="flex flex-col gap-2">
        <h2 className="text-body font-semibold">{t("listTitle")}</h2>
        <ol className="divide-y rounded-xl border bg-card">
          {rows.map((row, index) => (
            <ReviewRow key={row.id} position={index + 1} item={row.item} />
          ))}
        </ol>
      </section>
      <p className="text-caption text-muted-foreground">{disclaimer}</p>
    </div>
  );
}
