import { useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";
import type { IngredientGroup } from "@/lib/ingredients/display";

/**
 * A group, not a finding: neutral colors, never severity or primary.
 *
 * i18n: useTranslations, not the async getTranslations, so the same component
 * renders in Server Components (the encyclopedia) and in Client Components
 * (scan review). On the client it reads NextIntlClientProvider's messages.
 */
export function IngredientGroupBadge({ group }: { group: IngredientGroup }) {
  const t = useTranslations("IngredientGroup");
  const label = group.kind === "activeClass" ? group.name : t(group.kind);

  return <Badge variant="secondary">{label}</Badge>;
}
