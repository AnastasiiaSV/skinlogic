"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  type RefCallback,
  startTransition,
  useEffect,
  useId,
  useReducer,
  useRef,
  useTransition,
} from "react";

import { MAX_NAMES } from "@/lib/ingredients/limits";

import { matchList, matchName, saveProduct } from "./actions";
import {
  draftReducer,
  initialDraft,
  isDuplicateName,
  isUnchangedText,
  type OpenEditor,
} from "./draft";
import { NameEditor } from "./name-editor";
import { ReviewStep } from "./review-step";
import { ScanHeader } from "./scan-header";
import {
  type EditorErrorCode,
  isProductNameError,
  type SaveErrorCode,
} from "./scan-error-text";
import { LIST_FIELD, TypeStep } from "./type-step";
import { CANCELLED, useCancellableRequest } from "./use-cancellable-request";

const TOTAL_STEPS = 2;

/** Where focus goes after the user's action; see the effect in ScanFlow. */
type FocusTarget =
  | { kind: "heading" }
  | { kind: "listField" }
  | { kind: "editorField" }
  | { kind: "edit"; id: number }
  | { kind: "add" }
  | { kind: "productName" }
  | { kind: "brand" };

/**
 * Adding a product without a photo: type the list, then review it.
 *
 * Next.js: with Cache Components the router doesn't unmount a page on
 * navigation; it hides it with React <Activity> and keeps its state (up to
 * three routes). So the draft survives a look at the shelf and back, which is
 * what we want. It is dropped explicitly: by Cancel and by a successful save.
 * The draft itself is a reducer: see ./draft.ts.
 */
export function ScanFlow({ disclaimer }: { disclaimer: string }) {
  const t = useTranslations("ScanPage");
  const [draft, dispatch] = useReducer(draftReducer, initialDraft);
  // One request at a time: the list on step 1, or one name in review.
  const request = useCancellableRequest();
  const router = useRouter();
  // React: isPending stays true from the call to saveProduct until the shelf
  // is on screen, so the button says "Saving…" the whole time.
  const [saving, startSaving] = useTransition();
  // Set at once, unlike `saving`, which changes only on the next render.
  // Cleared when the call settles, success included: <Activity> keeps this
  // component mounted, and the next product must be savable.
  const saveInFlight = useRef(false);
  const saveAlertId = useId();

  const headingRef = useRef<HTMLHeadingElement>(null);
  const listFieldRef = useRef<HTMLTextAreaElement>(null);
  const editorInputRef = useRef<HTMLInputElement>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const productNameRef = useRef<HTMLInputElement>(null);
  const brandRef = useRef<HTMLInputElement>(null);
  const editButtons = useRef(new Map<number, HTMLButtonElement>());
  // Set by the user's actions, used once by the effect below. Not derived from
  // the state: <Activity> re-runs effects each time it shows the page again,
  // and returning to the page must not move the focus.
  const pendingFocus = useRef<FocusTarget | null>(null);

  function focusTarget(target: FocusTarget): HTMLElement | null | undefined {
    switch (target.kind) {
      case "heading":
        return headingRef.current;
      case "listField":
        return listFieldRef.current;
      case "editorField":
        return editorInputRef.current;
      case "edit":
        return editButtons.current.get(target.id);
      case "add":
        return addButtonRef.current;
      case "productName":
        return productNameRef.current;
      case "brand":
        return brandRef.current;
    }
  }

  useEffect(() => {
    const target = pendingFocus.current;
    pendingFocus.current = null;
    if (target === null) {
      return;
    }
    focusTarget(target)?.focus();
  });

  function editButtonRef(id: number): RefCallback<HTMLButtonElement> {
    return (element) => {
      if (element === null) {
        return;
      }
      editButtons.current.set(id, element);
      return () => {
        editButtons.current.delete(id);
      };
    };
  }

  /** Where focus returns when an editor closes: the button that opened it. */
  function opener(editor: OpenEditor): FocusTarget {
    return editor?.kind === "row"
      ? { kind: "edit", id: editor.id }
      : { kind: "add" };
  }

  async function submitList(formData: FormData) {
    // From the form, not from state: a form sent before hydration is replayed
    // by React once the page hydrates, and then only the form has the text.
    // It goes into state at once, so an error doesn't clear the field.
    const value = formData.get(LIST_FIELD);
    const typed = typeof value === "string" ? value : "";
    dispatch({ type: "listSubmitted", text: typed });

    // Sent back unchanged: parsing it again would undo edits the parser
    // can't reproduce, such as a name with a comma in it.
    if (isUnchangedText(typed, draft.rows)) {
      dispatch({ type: "reviewResumed" });
      pendingFocus.current = { kind: "heading" };
      return;
    }

    // Next.js: a Server Action called like a function. Next sends a POST
    // with the serialized argument and returns the action's result.
    const result = await request.run(() => matchList(typed));
    if (result === CANCELLED) {
      return;
    }

    // React: updates after an await are not part of the form's transition
    // unless wrapped again.
    startTransition(() => {
      if (result.ok) {
        dispatch({ type: "listMatched", items: result.items });
        pendingFocus.current = { kind: "heading" };
      } else {
        dispatch({ type: "listFailed", error: result.error });
        pendingFocus.current = { kind: "listField" };
      }
    });
  }

  function openEditor(editor: NonNullable<OpenEditor>) {
    dispatch({ type: "editorOpened", editor });
    pendingFocus.current = { kind: "editorField" };
  }

  /** Cancel or Escape in the editor, also while its request runs. */
  function closeEditor() {
    request.cancel();
    dispatch({ type: "editorClosed" });
    pendingFocus.current = opener(draft.editor);
  }

  /**
   * Checks the name on the client, then matches it on the server. The client
   * checks are for a quick answer, not protection: the action validates the
   * name again, and it alone can tell whether the session is still valid.
   */
  async function submitName(name: string): Promise<EditorErrorCode | null> {
    const editor = draft.editor;
    if (editor === null) {
      return null;
    }
    const rowId = editor.kind === "row" ? editor.id : undefined;

    if (rowId !== undefined) {
      const row = draft.rows.find((candidate) => candidate.id === rowId);
      // The same tidying as the server's: only a real change is sent.
      if (row?.item.label === name.trim().replace(/\s+/g, " ")) {
        dispatch({ type: "editorClosed" });
        pendingFocus.current = opener(editor);
        return null;
      }
    }
    if (isDuplicateName(name, draft.rows, rowId)) {
      return "duplicate";
    }
    if (rowId === undefined && draft.rows.length >= MAX_NAMES) {
      return "tooManyNames";
    }

    const result = await request.run(() => matchName(name));
    // Cancelled: Cancel has already closed the editor and moved the focus.
    // A late answer must not look like a success.
    if (result === CANCELLED) {
      return null;
    }
    if (!result.ok) {
      return result.error;
    }

    startTransition(() => {
      if (rowId !== undefined) {
        dispatch({ type: "rowReplaced", id: rowId, item: result.item });
      } else {
        dispatch({ type: "rowAdded", item: result.item });
      }
      pendingFocus.current = opener(editor);
    });
    return null;
  }

  function removeRow(id: number) {
    const index = draft.rows.findIndex((row) => row.id === id);
    const neighbour = draft.rows[index + 1] ?? draft.rows[index - 1];
    dispatch({ type: "rowRemoved", id });
    pendingFocus.current =
      neighbour === undefined
        ? { kind: "add" }
        : { kind: "edit", id: neighbour.id };
  }

  /** Back in the header and "Edit as text": step 1 with the current list. */
  function backToText() {
    request.cancel();
    dispatch({ type: "backToText" });
    pendingFocus.current = { kind: "heading" };
  }

  /**
   * Sends the reviewed product. Not through useCancellableRequest: a write
   * can't be taken back, so its answer must never be ignored.
   */
  function save() {
    // A second click, or Enter in a field, while the first save runs.
    if (saving || saveInFlight.current) {
      return;
    }
    if (draft.editor !== null) {
      dispatch({ type: "saveFailed", error: "editorOpen" });
      pendingFocus.current = { kind: "editorField" };
      return;
    }

    // Only the names: the server decides the ingredient links and the hash.
    const input = {
      name: draft.productName,
      brand: draft.brand,
      labels: draft.rows.map((row) => row.item.label),
    };
    saveInFlight.current = true;

    startSaving(async () => {
      let result: { ok: true } | { ok: false; error: SaveErrorCode };
      try {
        result = await saveProduct(input);
      } catch {
        // Offline, or the answer was lost, possibly after the commit: the
        // product may be on the shelf. Never retried automatically.
        result = { ok: false, error: "unconfirmed" };
      } finally {
        saveInFlight.current = false;
      }

      // React: updates after an await need their own startTransition. With
      // the same one, `saving` stays true until they are on screen.
      startSaving(() => {
        if (result.ok) {
          // Next.js: in one transition, so React keeps showing review until
          // the shelf is ready, then switches at once. The reset step 1 is
          // never on screen: this page is hidden by then.
          dispatch({ type: "reset" });
          router.push("/shelf");
        } else {
          dispatch({ type: "saveFailed", error: result.error });
          pendingFocus.current = saveErrorFocus(result.error);
        }
      });
    });
  }

  function cancel() {
    request.cancel();
    dispatch({ type: "reset" });
  }

  const onReview = draft.step === "review";
  const { editor } = draft;
  const editedRow =
    editor?.kind === "row"
      ? draft.rows.find((row) => row.id === editor.id)
      : undefined;
  const editorNode = editor !== null && (
    <NameEditor
      key={editor.kind === "row" ? editor.id : "new"}
      initialName={editedRow?.item.label ?? ""}
      onSubmit={submitName}
      onCancel={closeEditor}
      onRemove={editedRow ? () => removeRow(editedRow.id) : undefined}
      inputRef={editorInputRef}
      describedBy={draft.saveError === "editorOpen" ? saveAlertId : undefined}
    />
  );

  return (
    <>
      <ScanHeader
        title={onReview ? t("review.title") : t("type.title")}
        current={onReview ? 2 : 1}
        total={TOTAL_STEPS}
        onBack={onReview ? backToText : undefined}
        onCancel={cancel}
        busy={saving}
        headingRef={headingRef}
      />
      <main className="flex flex-1 flex-col">
        {onReview ? (
          <ReviewStep
            rows={draft.rows}
            editor={editor}
            editorNode={editorNode}
            announcement={draft.announcement}
            disclaimer={disclaimer}
            productName={draft.productName}
            brand={draft.brand}
            saveError={draft.saveError}
            saving={saving}
            saveAlertId={saveAlertId}
            onProductNameChange={(name) =>
              dispatch({ type: "productNameChanged", name })
            }
            onBrandChange={(brand) => dispatch({ type: "brandChanged", brand })}
            onSave={save}
            onSignIn={() => dispatch({ type: "saveErrorCleared" })}
            productNameRef={productNameRef}
            brandRef={brandRef}
            onEdit={(id) => openEditor({ kind: "row", id })}
            onAdd={() => openEditor({ kind: "new" })}
            onEditAsText={backToText}
            editButtonRef={editButtonRef}
            addButtonRef={addButtonRef}
          />
        ) : (
          <TypeStep
            text={draft.text}
            error={draft.listError}
            onTextChange={(text) => dispatch({ type: "textChanged", text })}
            onSignIn={() => dispatch({ type: "listErrorCleared" })}
            onSubmit={submitList}
            fieldRef={listFieldRef}
          />
        )}
      </main>
    </>
  );
}

/**
 * A field error moves the focus to its field. Other errors leave it where it
 * is, on Save or in the field where Enter was pressed, next to the alert.
 */
function saveErrorFocus(error: SaveErrorCode): FocusTarget | null {
  if (isProductNameError(error)) {
    return { kind: "productName" };
  }
  return error === "brandTooLong" ? { kind: "brand" } : null;
}
