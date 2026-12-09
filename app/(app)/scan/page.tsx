import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ScanPage");
  return { title: t("title") };
}

// TODO(scan): this becomes a step-by-step flow without the tab bar, probably in
// its own route group, because a page can't opt out of its parent layout.
export default async function ScanPage() {
  const t = await getTranslations("ScanPage");
  const tCommon = await getTranslations("Common");

  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-page-title">{t("title")}</h1>
      <p className="text-muted-foreground">{tCommon("comingSoon")}</p>
    </div>
  );
}
