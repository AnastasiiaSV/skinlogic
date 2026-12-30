import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode, Ref, RefCallback } from "react";

import { Button } from "@/components/ui/button";

import type { Announcement, DraftRow, OpenEditor } from "./draft";
import { ReviewRow } from "./review-row";

interface ReviewStepProps {
  rows: readonly DraftRow[];
  editor: OpenEditor;
  /** The NameEditor for `editor`, rendered where it belongs. */
  editorNode: ReactNode;
  announcement: Announcement;
  disclaimer: string;
  onEdit: (id: number) => void;
  onAdd: () => void;
  onEditAsText: () => void;
  editButtonRef: (id: number) => RefCallback<HTMLButtonElement>;
  addButtonRef: Ref<HTMLButtonElement>;
}

/** Step 2: the list as matched, each row editable. */
export function ReviewStep({
  rows,
  editor,
  editorNode,
  announcement,
  disclaimer,
  onEdit,
  onAdd,
  onEditAsText,
  editButtonRef,
  addButtonRef,
}: ReviewStepProps) {
  const t = useTranslations("ScanPage.review");
  const noDataCount = rows.filter((row) => row.item.ingredient === null).length;
  // One editor at a time: while one is open, nothing else opens another.
  const editorOpen = editor !== null;

  return (
    <div className="mx-auto flex w-full max-w-160 flex-col gap-4 px-page py-6">
      {rows.length === 0 ? (
        <p className="text-body">{t("empty")}</p>
      ) : (
        <p className="text-body">
          {t("found", { count: rows.length })}
          {noDataCount > 0 && <> {t("noDataCount", { count: noDataCount })}</>}
        </p>
      )}

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-body font-semibold">{t("listTitle")}</h2>
          <Button
            variant="link"
            onClick={onEditAsText}
            disabled={editorOpen}
            className="px-0"
          >
            {t("editAsText")}
          </Button>
        </div>
        <div className="rounded-xl border bg-card">
          {rows.length > 0 && (
            <ol className="divide-y border-b">
              {rows.map((row, index) => (
                <ReviewRow
                  key={row.id}
                  position={index + 1}
                  item={row.item}
                  editor={
                    editor?.kind === "row" && editor.id === row.id
                      ? editorNode
                      : null
                  }
                  editDisabled={editorOpen}
                  onEdit={() => onEdit(row.id)}
                  editButtonRef={editButtonRef(row.id)}
                />
              ))}
            </ol>
          )}
          {/* Outside the <ol>: adding is not an ingredient. */}
          <div className="px-4 py-3">
            {editor?.kind === "new" ? (
              editorNode
            ) : (
              <Button
                ref={addButtonRef}
                variant="ghost"
                onClick={onAdd}
                disabled={editorOpen}
                className="-mx-2 w-[calc(100%+1rem)] justify-start"
              >
                <Plus aria-hidden />
                {t("add")}
              </Button>
            )}
          </div>
        </div>
      </section>

      <p className="text-caption text-muted-foreground">{disclaimer}</p>

      {/* Always in the DOM: a status region that appears together with its
          text is often not read. The text changes after each edit. */}
      <p role="status" className="sr-only">
        {announcement === null
          ? ""
          : announcement.kind === "updated"
            ? t("updated", { name: announcement.name })
            : announcement.kind === "added"
              ? t("added", { name: announcement.name })
              : t("removed", { name: announcement.name })}
      </p>
    </div>
  );
}
