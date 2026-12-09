import Link from "next/link";
import { getTranslations } from "next-intl/server";

// Next.js: rendered when this segment's page calls notFound(). It sits inside
// the (public) layout, so the 404 keeps the public header and footer.
export default async function IngredientNotFound() {
  const t = await getTranslations("IngredientNotFound");

  return (
    <div className="my-auto flex flex-col items-start gap-4">
      <h1 className="text-page-title">{t("title")}</h1>
      <p className="text-reading text-muted-foreground">{t("description")}</p>
      <Link
        href="/ingredients"
        className="inline-flex min-h-11 items-center rounded-lg font-medium text-primary underline underline-offset-4"
      >
        {t("browseLink")}
      </Link>
    </div>
  );
}
