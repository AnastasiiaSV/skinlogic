import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, type Ref, type RefCallback, useId } from "react";

import { Button } from "@/components/ui/button";

import type { Announcement, DraftRow, OpenEditor } from "./draft";
import { ProductFields } from "./product-fields";
import {
  type AlertAction,
  RequestAlert,
  useSignInAction,
} from "./request-alert";
import { ReviewRow } from "./review-row";
import {
  isProductNameError,
  type SaveErrorCode,
  useSaveErrorText,
} from "./scan-error-text";

interface ReviewStepProps {
  rows: readonly DraftRow[];
  editor: OpenEditor;
  /** The NameEditor for `editor`, rendered where it belongs. */
  editorNode: ReactNode;
  announcement: Announcement;
  disclaimer: string;
  productName: string;
  brand: string;
  saveError: SaveErrorCode | null;
  saving: boolean;
  /** The alert's id: the row editor points at it for "editorOpen". */
  saveAlertId: string;
  onProductNameChange: (name: string) => void;
  onBrandChange: (brand: string) => void;
  onSave: () => void;
  /** The user followed the sign-in link. */
  onSignIn: () => void;
  productNameRef: Ref<HTMLInputElement>;
  brandRef: Ref<HTMLInputElement>;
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
  productName,
  brand,
  saveError,
  saving,
  saveAlertId,
  onProductNameChange,
  onBrandChange,
  onSave,
  onSignIn,
  productNameRef,
  brandRef,
  onEdit,
  onAdd,
  onEditAsText,
  editButtonRef,
  addButtonRef,
}: ReviewStepProps) {
  const t = useTranslations("ScanPage");
  const tReview = useTranslations("ScanPage.review");
  const errorText = useSaveErrorText();
  const signInAction = useSignInAction(onSignIn);
  const formId = useId();

  const noDataCount = rows.filter((row) => row.item.ingredient === null).length;
  // One editor at a time: while one is open, nothing else opens another.
  // Nothing changes the list while it is being saved either.
  const editorOpen = editor !== null;
  const locked = editorOpen || saving;

  // Errors of a field are shown under it; the rest go to the alert.
  const alertError =
    saveError !== null &&
    !isProductNameError(saveError) &&
    saveError !== "brandTooLong"
      ? saveError
      : null;
  // A way to look at the shelf without leaving the draft: Cancel would drop
  // it, and the product may not have been saved. The error stays, so it
  // still explains the draft if the user comes back.
  const openShelf: AlertAction = {
    href: "/shelf",
    label: t("errors.openShelf"),
  };
  const alertAction =
    alertError === "sessionExpired"
      ? signInAction
      : alertError === "unconfirmed"
        ? openShelf
        : undefined;

  return (
    <div className="flex flex-1 flex-col">
      <div className="mx-auto flex w-full max-w-160 flex-1 flex-col gap-4 px-page py-6">
        <ProductFields
          formId={formId}
          name={productName}
          brand={brand}
          error={saveError}
          saving={saving}
          onNameChange={onProductNameChange}
          onBrandChange={onBrandChange}
          onSubmit={onSave}
          nameRef={productNameRef}
          brandRef={brandRef}
        />

        {rows.length === 0 ? (
          <p className="text-body">{tReview("empty")}</p>
        ) : (
          <p className="text-body">
            {tReview("found", { count: rows.length })}
            {noDataCount > 0 && (
              <> {tReview("noDataCount", { count: noDataCount })}</>
            )}
          </p>
        )}

        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-body font-semibold">{tReview("listTitle")}</h2>
            <Button
              variant="link"
              onClick={onEditAsText}
              disabled={locked}
              className="px-0"
            >
              {tReview("editAsText")}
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
                    editDisabled={locked}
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
                  disabled={locked}
                  className="-mx-2 w-[calc(100%+1rem)] justify-start"
                >
                  <Plus aria-hidden />
                  {tReview("add")}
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
              ? tReview("updated", { name: announcement.name })
              : announcement.kind === "added"
                ? tReview("added", { name: announcement.name })
                : tReview("removed", { name: announcement.name })}
        </p>
      </div>

      {/* Sticky, as on step 1: it stays in the flow and sticks to the bottom
          of the screen while the list is taller than the screen. */}
      <div className="sticky bottom-0 border-t bg-card pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex w-full max-w-160 flex-col gap-2 px-page py-3">
          {alertError !== null && (
            <RequestAlert
              id={saveAlertId}
              message={errorText(alertError)}
              pending={saving}
              action={alertAction}
            />
          )}
          {/* Outside the form, which holds only the two fields: form={formId}
              submits it. focusableWhenDisabled: Base UI marks the button
              aria-disabled and ignores clicks, but keeps it focusable. A
              native disabled would drop the focus to <body> mid-save.
              pointer-events-auto undoes the Button default for aria-disabled:
              otherwise a second click falls through the button, and focus
              leaves it. */}
          <Button
            type="submit"
            form={formId}
            size="lg"
            disabled={saving}
            focusableWhenDisabled
            className="w-full aria-disabled:pointer-events-auto"
          >
            {saving ? t("save.saving") : t("save.submit")}
          </Button>
        </div>
      </div>
    </div>
  );
}
