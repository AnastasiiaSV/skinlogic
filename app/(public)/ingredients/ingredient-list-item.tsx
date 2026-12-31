import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { IngredientGroupBadge } from "@/components/ingredient-group-badge";
import type { IngredientListEntry } from "@/lib/ingredients/queries";

/** One row of an ingredient list: the whole row links to the ingredient page. */
export async function IngredientListItem({
  ingredient,
}: {
  ingredient: IngredientListEntry;
}) {
  const t = await getTranslations("IngredientNames");
  const { slug, name, inciName, group } = ingredient;

  return (
    <Link
      href={`/ingredients/${slug}`}
      // Hover underlines the name instead of filling the row: bg-muted is the
      // same color as the group badge, which would vanish into it.
      // -mx-2 px-2: the focus outline reaches past the text, while the text
      // stays aligned with the page heading.
      className="group -mx-2 flex min-h-11 items-center justify-between gap-3 rounded-lg px-2 py-3"
    >
      <span className="flex min-w-0 flex-col">
        <span className="text-body font-medium underline-offset-4 group-hover:underline">
          {name}
        </span>
        {inciName !== null && (
          <span className="text-caption text-muted-foreground">
            {t("inciName", { name: inciName })}
          </span>
        )}
      </span>
      {group !== null && <IngredientGroupBadge group={group} />}
    </Link>
  );
}
