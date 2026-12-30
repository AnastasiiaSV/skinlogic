import { Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode, Ref } from "react";

import { IngredientGroupBadge } from "@/components/ingredient-group-badge";
import { NoDataBadge } from "@/components/no-data-badge";
import { Button } from "@/components/ui/button";
import type { IngredientMatch } from "@/lib/ingredients/match-query";

interface ReviewRowProps {
  position: number;
  item: IngredientMatch;
  /** The open editor, shown instead of the row's content. */
  editor: ReactNode;
  /** Another editor is open: one at a time. */
  editDisabled: boolean;
  onEdit: () => void;
  editButtonRef: Ref<HTMLButtonElement>;
}

/** One name from the label, with what it was matched to. */
export function ReviewRow({
  position,
  item,
  editor,
  editDisabled,
  onEdit,
  editButtonRef,
}: ReviewRowProps) {
  const t = useTranslations("ScanPage.review");
  const { label, ingredient } = item;

  return (
    <li className="flex gap-3 px-4 py-3">
      <span className="min-w-6 pt-0.5 text-caption text-muted-foreground tabular-nums">
        {position}
      </span>
      {editor ?? (
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex items-start gap-2">
            {/* The badge moves under the name only when it doesn't fit next
                to it: the name keeps at least 9rem before anything wraps. A
                breakpoint would also move short badges that do fit. */}
            <div className="flex min-w-0 flex-1 flex-wrap items-start gap-x-2 gap-y-1">
              {/* Long names wrap rather than being cut: the whole name is
                  what the user checks against the label. */}
              <span className="min-w-0 flex-1 basis-36 text-body font-medium wrap-break-word">
                {label}
              </span>
              {ingredient === null ? (
                <NoDataBadge />
              ) : (
                ingredient.group !== null && (
                  <IngredientGroupBadge group={ingredient.group} />
                )
              )}
            </div>
            {/* Outside the wrapping group, so it stays top right. The negative
                margins keep the 44px target without making every row taller. */}
            <Button
              ref={editButtonRef}
              variant="ghost"
              size="icon"
              onClick={onEdit}
              disabled={editDisabled}
              aria-label={t("edit", { name: label })}
              className="-my-2.5 -mr-2 shrink-0"
            >
              <Pencil aria-hidden />
            </Button>
          </div>
          {ingredient === null ? (
            <p className="text-caption text-muted-foreground">
              {t("noDataHint")}
            </p>
          ) : (
            !ingredient.isNamedOnLabel && (
              <p className="text-caption text-muted-foreground">
                {t("matchedTo", { name: ingredient.name })}
              </p>
            )
          )}
        </div>
      )}
    </li>
  );
}
