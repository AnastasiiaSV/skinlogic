import { formatIngredientList } from "@/lib/ingredients/format-list";
// Types only: the values live on the server.
import type { IngredientMatch } from "@/lib/ingredients/match-query";
import { normalizeIngredientName } from "@/lib/ingredients/normalize";

import type { ScanErrorCode } from "./scan-error-text";

// The scan draft: what the user has typed and reviewed, before it is saved.
// A pure reducer, so every change to the list is a named action with tests.

export type Step = "type" | "review";

export interface DraftRow {
  /** Stable while the row is edited; the React key. */
  id: number;
  item: IngredientMatch;
}

/** At most one editor is open: a row's, or the one that adds a row. */
export type OpenEditor = { kind: "row"; id: number } | { kind: "new" } | null;

/** What the status region says after a change. A code: the UI adds the text. */
export type Announcement = {
  kind: "updated" | "added" | "removed";
  name: string;
} | null;

export interface Draft {
  step: Step;
  /** The text on step 1. */
  text: string;
  /** The last matchList error, shown on step 1. */
  listError: ScanErrorCode | null;
  rows: DraftRow[];
  editor: OpenEditor;
  announcement: Announcement;
  /**
   * The id for the next row. Ids come from the state, not from Math.random()
   * or useId: the reducer must stay pure, and React may call it twice.
   */
  nextId: number;
}

export type DraftAction =
  | { type: "textChanged"; text: string }
  | { type: "listSubmitted"; text: string }
  | { type: "listMatched"; items: readonly IngredientMatch[] }
  | { type: "listFailed"; error: ScanErrorCode }
  | { type: "listErrorCleared" }
  | { type: "reviewResumed" }
  | { type: "backToText" }
  | { type: "editorOpened"; editor: NonNullable<OpenEditor> }
  | { type: "editorClosed" }
  | { type: "rowReplaced"; id: number; item: IngredientMatch }
  | { type: "rowAdded"; item: IngredientMatch }
  | { type: "rowRemoved"; id: number }
  | { type: "reset" };

export const initialDraft: Draft = {
  step: "type",
  text: "",
  listError: null,
  rows: [],
  editor: null,
  announcement: null,
  nextId: 0,
};

export function draftReducer(draft: Draft, action: DraftAction): Draft {
  switch (action.type) {
    case "textChanged":
      return { ...draft, text: action.text, listError: null };

    // The text as sent. The old error stays until the answer replaces it, so
    // the form can show that a request is running in its place.
    case "listSubmitted":
      return { ...draft, text: action.text };

    case "listMatched": {
      const rows = action.items.map((item, index) => ({
        id: draft.nextId + index,
        item,
      }));
      return {
        ...draft,
        step: "review",
        listError: null,
        rows,
        editor: null,
        announcement: null,
        nextId: draft.nextId + rows.length,
      };
    }

    case "listFailed":
      return { ...draft, listError: action.error };

    // The user followed the sign-in link: the message must not be waiting
    // for them when they come back.
    case "listErrorCleared":
      return { ...draft, listError: null };

    // The text was sent back unchanged: keep the rows and their edits.
    case "reviewResumed":
      return {
        ...draft,
        step: "review",
        listError: null,
        editor: null,
        announcement: null,
      };

    case "backToText":
      return {
        ...draft,
        step: "type",
        text: formatIngredientList(labelsOf(draft.rows)),
        listError: null,
        editor: null,
        announcement: null,
      };

    case "editorOpened":
      if (action.editor.kind === "row" && !hasRow(draft, action.editor.id)) {
        return draft;
      }
      return { ...draft, editor: action.editor };

    case "editorClosed":
      return { ...draft, editor: null };

    case "rowReplaced":
      if (!hasRow(draft, action.id)) {
        return draft;
      }
      return {
        ...draft,
        rows: draft.rows.map((row) =>
          row.id === action.id ? { id: row.id, item: action.item } : row,
        ),
        editor: null,
        announcement: { kind: "updated", name: action.item.label },
      };

    case "rowAdded":
      return {
        ...draft,
        rows: [...draft.rows, { id: draft.nextId, item: action.item }],
        editor: null,
        announcement: { kind: "added", name: action.item.label },
        nextId: draft.nextId + 1,
      };

    case "rowRemoved": {
      const removed = draft.rows.find((row) => row.id === action.id);
      if (removed === undefined) {
        return draft;
      }
      return {
        ...draft,
        rows: draft.rows.filter((row) => row.id !== action.id),
        editor: null,
        announcement: { kind: "removed", name: removed.item.label },
      };
    }

    // Ids keep counting, so a row of the next list never reuses a key.
    case "reset":
      return { ...initialDraft, nextId: draft.nextId };
  }
}

/**
 * True when the name is already in the list, the row being edited aside.
 * Compared in normalized form, so "retinol*" repeats "Retinol". Different
 * names of one ingredient ("Aqua", "Water") are not duplicates: the list
 * stays as printed on the label.
 */
export function isDuplicateName(
  name: string,
  rows: readonly DraftRow[],
  exceptId?: number,
): boolean {
  const normalized = normalizeIngredientName(name);
  return rows.some(
    (row) =>
      row.id !== exceptId &&
      normalizeIngredientName(row.item.label) === normalized,
  );
}

/**
 * True when step 1 sends back exactly the text made from the current rows.
 * Parsing it again would undo edits the parser can't reproduce, such as a
 * name with a comma in it. An empty list is never "unchanged": its text is
 * empty, and an empty text is an error, not a list to keep.
 */
export function isUnchangedText(
  text: string,
  rows: readonly DraftRow[],
): boolean {
  return rows.length > 0 && text === formatIngredientList(labelsOf(rows));
}

function hasRow(draft: Draft, id: number): boolean {
  return draft.rows.some((row) => row.id === id);
}

function labelsOf(rows: readonly DraftRow[]): string[] {
  return rows.map((row) => row.item.label);
}
