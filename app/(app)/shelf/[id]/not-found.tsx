import Link from "next/link";
import { getTranslations } from "next-intl/server";

// One page for a malformed id, a missing product and someone else's product,
// so the response never tells which ids exist.
export default async function ProductNotFound() {
  const t = await getTranslations("ProductNotFound");

  return (
    <div className="flex flex-col items-start gap-4">
      <h1 className="text-page-title">{t("title")}</h1>
      <p className="text-reading text-muted-foreground">{t("description")}</p>
      <Link
        href="/shelf"
        className="inline-flex min-h-11 items-center rounded-lg font-medium text-primary underline underline-offset-4"
      >
        {t("backToShelf")}
      </Link>
    </div>
  );
}
