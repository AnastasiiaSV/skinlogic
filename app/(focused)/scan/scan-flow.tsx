"use client";

import { useTranslations } from "next-intl";
import {
  type RefCallback,
  startTransition,
  useEffect,
  useReducer,
  useRef,
} from "react";

import { MAX_NAMES } from "@/lib/ingredients/limits";

import { matchList, matchName } from "./actions";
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
import type { EditorErrorCode } from "./scan-error-text";
import { LIST_FIELD, TypeStep } from "./type-step";
import { CANCELLED, useCancellableRequest } from "./use-cancellable-request";

const TOTAL_STEPS = 2;

/** Where focus goes after the user's action; see the effect in ScanFlow. */
type FocusTarget =
  | { kind: "heading" }
  | { kind: "listField" }
  | { kind: "editorField" }
  | { kind: "edit"; id: number }
  | { kind: "add" };

/**
 * Adding a product without a photo: type the list, then review it.
 *
 * Next.js: with Cache Components the router doesn't unmount a page on
 * navigation; it hides it with React <Activity> and keeps its state (up to
 * three routes). So the draft survives a look at the shelf and back, which is
 * what we want. It is dropped explicitly: by Cancel (and later by saving).
 * The draft itself is a reducer: see ./draft.ts.
 */
export function ScanFlow({ disclaimer }: { disclaimer: string }) {
  const t = useTranslations("ScanPage");
  const [draft, dispatch] = useReducer(draftReducer, initialDraft);
  // One request at a time: the list on step 1, or one name in review.
  const request = useCancellableRequest();

  const headingRef = useRef<HTMLHeadingElement>(null);
  const listFieldRef = useRef<HTMLTextAreaElement>(null);
  const editorInputRef = useRef<HTMLInputElement>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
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
