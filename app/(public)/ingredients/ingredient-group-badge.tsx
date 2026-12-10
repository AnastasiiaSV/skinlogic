import { getTranslations } from "next-intl/server";

import { Badge } from "@/components/ui/badge";
import type { IngredientGroup } from "@/lib/ingredients/display";

/** A group, not a finding: neutral colors, never severity or primary. */
export async function IngredientGroupBadge({
  group,
}: {
  group: IngredientGroup;
}) {
  const t = await getTranslations("IngredientGroup");
  const label = group.kind === "activeClass" ? group.name : t(group.kind);

  return <Badge variant="secondary">{label}</Badge>;
}
