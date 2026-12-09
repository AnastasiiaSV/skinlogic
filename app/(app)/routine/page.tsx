import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("RoutinePage");
  return { title: t("title") };
}

export default async function RoutinePage() {
  const t = await getTranslations("RoutinePage");
  const tCommon = await getTranslations("Common");

  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-page-title">{t("title")}</h1>
      <p className="text-muted-foreground">{tCommon("comingSoon")}</p>
    </div>
  );
}
