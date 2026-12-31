import { describe, expect, it } from "vitest";

import type { IngredientId } from "@/lib/db/ids";
import type { IngredientMatch } from "@/lib/ingredients/match-query";

import {
  type Draft,
  type DraftAction,
  draftReducer,
  initialDraft,
  isDuplicateName,
  isUnchangedText,
} from "./draft";
import type { SaveErrorCode } from "./scan-error-text";

function match(label: string, slug: string | null = null): IngredientMatch {
  return {
    label,
    ingredient:
      slug === null
        ? null
        : {
            id: 1 as IngredientId,
            slug,
            name: label,
            isNamedOnLabel: true,
            group: null,
          },
  };
}

function run(...actions: DraftAction[]): Draft {
  return actions.reduce(draftReducer, initialDraft);
}

const reviewed = run(
  { type: "listSubmitted", text: "Aqua, Retinol, Unknownium" },
  {
    type: "listMatched",
    items: [
      match("Aqua", "water"),
      match("Retinol", "retinol"),
      match("Unknownium"),
    ],
  },
);

const labels = (draft: Draft) => draft.rows.map((row) => row.item.label);
const ids = (draft: Draft) => draft.rows.map((row) => row.id);

describe("draftReducer", () => {
  it("changes the text and clears the list error", () => {
    const failed = run({ type: "listFailed", error: "listEmpty" });
    expect(
      draftReducer(failed, { type: "textChanged", text: "Aqua" }),
    ).toMatchObject({
      text: "Aqua",
      listError: null,
    });
  });

  it("keeps the old error while a list is being sent", () => {
    const failed = run({ type: "listFailed", error: "unexpected" });
    expect(
      draftReducer(failed, { type: "listSubmitted", text: "Aqua" }),
    ).toMatchObject({
      text: "Aqua",
      listError: "unexpected",
    });
  });

  it("clears the list error", () => {
    const failed = run({ type: "listFailed", error: "sessionExpired" });
    expect(draftReducer(failed, { type: "listErrorCleared" })).toMatchObject({
      listError: null,
    });
  });

  it("opens review with one row per match, each with its own id", () => {
    expect(reviewed.step).toBe("review");
    expect(labels(reviewed)).toEqual(["Aqua", "Retinol", "Unknownium"]);
    expect(ids(reviewed)).toEqual([0, 1, 2]);
    expect(reviewed.nextId).toBe(3);
  });

  it("stores a failed list as the step 1 error", () => {
    expect(run({ type: "listFailed", error: "tooManyNames" })).toMatchObject({
      step: "type",
      listError: "tooManyNames",
    });
  });

  it("goes back to the text as a comma-separated list", () => {
    const back = draftReducer(
      { ...reviewed, editor: { kind: "new" } },
      { type: "backToText" },
    );
    expect(back).toMatchObject({
      step: "type",
      text: "Aqua, Retinol, Unknownium",
      editor: null,
    });
    expect(back.rows).toBe(reviewed.rows);
  });

  it("resumes review with the same rows and ids, without the old error", () => {
    const back = draftReducer(reviewed, { type: "backToText" });
    const failed = draftReducer(back, {
      type: "listFailed",
      error: "unexpected",
    });
    const resumed = draftReducer(failed, { type: "reviewResumed" });
    expect(resumed).toMatchObject({ step: "review", listError: null });
    expect(resumed.rows).toBe(reviewed.rows);
  });

  it("opens and closes one editor", () => {
    const open = draftReducer(reviewed, {
      type: "editorOpened",
      editor: { kind: "row", id: 1 },
    });
    expect(open.editor).toEqual({ kind: "row", id: 1 });
    expect(draftReducer(open, { type: "editorClosed" }).editor).toBeNull();
  });

  it("replaces a row in place, keeps its id and closes the editor", () => {
    const open = draftReducer(reviewed, {
      type: "editorOpened",
      editor: { kind: "row", id: 1 },
    });
    const replaced = draftReducer(open, {
      type: "rowReplaced",
      id: 1,
      item: match("Retinal", "retinal"),
    });
    expect(labels(replaced)).toEqual(["Aqua", "Retinal", "Unknownium"]);
    expect(ids(replaced)).toEqual([0, 1, 2]);
    expect(replaced.editor).toBeNull();
    expect(replaced.announcement).toEqual({ kind: "updated", name: "Retinal" });
  });

  it("adds a row at the end", () => {
    const added = draftReducer(
      { ...reviewed, editor: { kind: "new" } },
      { type: "rowAdded", item: match("Glycerin", "glycerin") },
    );
    expect(labels(added)).toEqual([
      "Aqua",
      "Retinol",
      "Unknownium",
      "Glycerin",
    ]);
    expect(added.editor).toBeNull();
    expect(added.announcement).toEqual({ kind: "added", name: "Glycerin" });
  });

  it("removes a row and announces its name", () => {
    const removed = draftReducer(reviewed, { type: "rowRemoved", id: 1 });
    expect(labels(removed)).toEqual(["Aqua", "Unknownium"]);
    expect(removed.announcement).toEqual({ kind: "removed", name: "Retinol" });
  });

  it("never reuses an id after a removal and an addition", () => {
    const actions: DraftAction[] = [
      { type: "rowRemoved", id: 2 },
      { type: "rowAdded", item: match("Glycerin") },
      { type: "rowRemoved", id: 3 },
      { type: "rowAdded", item: match("Niacinamide") },
    ];
    const draft = actions.reduce(draftReducer, reviewed);
    expect(ids(draft)).toEqual([0, 1, 4]);
  });

  it("keeps an empty list in review", () => {
    const empty = [0, 1, 2].reduce(
      (draft, id) => draftReducer(draft, { type: "rowRemoved", id }),
      reviewed,
    );
    expect(empty).toMatchObject({ step: "review", rows: [] });
  });

  it.each<DraftAction>([
    { type: "editorOpened", editor: { kind: "row", id: 99 } },
    { type: "rowReplaced", id: 99, item: match("Retinal") },
    { type: "rowRemoved", id: 99 },
  ])("ignores $type for a row that is gone", (action) => {
    expect(draftReducer(reviewed, action)).toBe(reviewed);
  });

  it.each<DraftAction>([
    { type: "reset" },
    { type: "backToText" },
    { type: "reviewResumed" },
    { type: "listMatched", items: [match("Aqua")] },
  ])("clears the announcement on $type", (action) => {
    const announced = draftReducer(reviewed, { type: "rowRemoved", id: 0 });
    expect(draftReducer(announced, action).announcement).toBeNull();
  });

  it("resets to an empty step 1 and keeps counting ids", () => {
    const reset = draftReducer(reviewed, { type: "reset" });
    expect(reset).toEqual({ ...initialDraft, nextId: 3 });
    const next = draftReducer(reset, {
      type: "listMatched",
      items: [match("Aqua")],
    });
    expect(ids(next)).toEqual([3]);
  });
});

describe("draftReducer: product and save", () => {
  const named = run(
    { type: "productNameChanged", name: "Night Serum" },
    { type: "brandChanged", brand: "Acme" },
    { type: "listSubmitted", text: "Aqua" },
    { type: "listMatched", items: [match("Aqua", "water")] },
  );
  const failed = (error: SaveErrorCode, draft: Draft = named) =>
    draftReducer(draft, { type: "saveFailed", error });

  it("keeps the name and brand through Edit as text and a new parse", () => {
    const reparsed = [
      { type: "backToText" },
      { type: "textChanged", text: "Aqua, Glycerin" },
      { type: "listMatched", items: [match("Aqua"), match("Glycerin")] },
    ] satisfies DraftAction[];
    const draft = reparsed.reduce(draftReducer, named);
    expect(draft).toMatchObject({ productName: "Night Serum", brand: "Acme" });
  });

  it("clears the name, the brand and the save error on reset", () => {
    const reset = draftReducer(failed("unconfirmed"), { type: "reset" });
    expect(reset).toMatchObject({
      productName: "",
      brand: "",
      saveError: null,
    });
  });

  it("stores a failed save without touching the rest of the draft", () => {
    const draft = failed("listInvalid");
    expect(draft).toEqual({ ...named, saveError: "listInvalid" });
  });

  it.each<{ error: SaveErrorCode; action: DraftAction }>([
    {
      error: "productNameEmpty",
      action: { type: "productNameChanged", name: "Serum" },
    },
    {
      error: "productNameTooLong",
      action: { type: "productNameChanged", name: "Serum" },
    },
    { error: "brandTooLong", action: { type: "brandChanged", brand: "Acme" } },
    { error: "listEmpty", action: { type: "rowAdded", item: match("Aqua") } },
    { error: "listInvalid", action: { type: "rowRemoved", id: 0 } },
    {
      error: "listInvalid",
      action: { type: "rowReplaced", id: 0, item: match("Water") },
    },
    {
      error: "listInvalid",
      action: { type: "listMatched", items: [match("Water")] },
    },
    { error: "editorOpen", action: { type: "editorClosed" } },
    { error: "editorOpen", action: { type: "rowRemoved", id: 0 } },
    { error: "sessionExpired", action: { type: "saveErrorCleared" } },
    { error: "unconfirmed", action: { type: "backToText" } },
    { error: "unexpected", action: { type: "backToText" } },
  ])("clears $error on $action.type", ({ error, action }) => {
    expect(draftReducer(failed(error), action).saveError).toBeNull();
  });

  it.each<{ error: SaveErrorCode; action: DraftAction }>([
    { error: "productNameEmpty", action: { type: "brandChanged", brand: "" } },
    { error: "brandTooLong", action: { type: "productNameChanged", name: "" } },
    {
      error: "listInvalid",
      action: { type: "productNameChanged", name: "Serum" },
    },
    {
      error: "productNameEmpty",
      action: { type: "rowAdded", item: match("Glycerin") },
    },
    { error: "editorOpen", action: { type: "brandChanged", brand: "Acme" } },
    {
      error: "unconfirmed",
      action: { type: "productNameChanged", name: "Serum" },
    },
    { error: "unconfirmed", action: { type: "rowRemoved", id: 0 } },
    { error: "unexpected", action: { type: "editorClosed" } },
    { error: "sessionExpired", action: { type: "brandChanged", brand: "" } },
  ])("keeps $error on $action.type", ({ error, action }) => {
    expect(draftReducer(failed(error), action).saveError).toBe(error);
  });
});

describe("isDuplicateName", () => {
  const rows = reviewed.rows;

  it("finds a repeat in another case and with a footnote mark", () => {
    expect(isDuplicateName("retinol*", rows)).toBe(true);
  });

  it("does not count the row being edited", () => {
    expect(isDuplicateName("RETINOL", rows, 1)).toBe(false);
  });

  it("still finds a repeat in another row while editing", () => {
    expect(isDuplicateName("aqua", rows, 1)).toBe(true);
  });

  it("allows another name of the same ingredient", () => {
    expect(isDuplicateName("Water", rows)).toBe(false);
  });
});

describe("isUnchangedText", () => {
  it("is true for the text made from the rows", () => {
    expect(isUnchangedText("Aqua, Retinol, Unknownium", reviewed.rows)).toBe(
      true,
    );
  });

  it("is false once the text is changed", () => {
    expect(
      isUnchangedText("Aqua, Retinol, Unknownium, Glycerin", reviewed.rows),
    ).toBe(false);
  });

  it("is false for an empty list", () => {
    expect(isUnchangedText("", [])).toBe(false);
  });
});
