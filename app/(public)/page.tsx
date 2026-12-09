import { getTranslations } from "next-intl/server";

export default async function HomePage() {
  const t = await getTranslations("HomePage");

  return (
    <div className="my-auto flex flex-col gap-4">
      <h1 className="text-page-title">{t("title")}</h1>
      <p className="text-reading text-muted-foreground">{t("tagline")}</p>
    </div>
  );
}
