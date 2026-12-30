import { CircleHelp } from "lucide-react";
import { useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";

/**
 * The ingredient is not in our database. Not a severity: grey, dashed, with
 * its own icon, so it never reads as "safe" or as a warning.
 */
export function NoDataBadge() {
  const t = useTranslations("NoData");

  return (
    <Badge className="border-dashed border-no-data-border bg-no-data-surface text-no-data">
      <CircleHelp aria-hidden data-icon="inline-start" />
      {t("label")}
    </Badge>
  );
}
