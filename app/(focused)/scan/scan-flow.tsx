"use client";

import { useTranslations } from "next-intl";
import { startTransition, useEffect, useReducer, useRef } from "react";

import { matchList } from "./actions";
import { draftReducer, initialDraft } from "./draft";
import { ReviewStep } from "./review-step";
import { ScanHeader } from "./scan-header";
import { LIST_FIELD, TypeStep } from "./type-step";
import { CANCELLED, useCancellableRequest } from "./use-cancellable-request";

const TOTAL_STEPS = 2;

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
  const request = useCancellableRequest();

  const headingRef = useRef<HTMLHeadingElement>(null);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  // Set by the user's actions, used once by the effect below. Not derived from
  // `step`: <Activity> re-runs effects each time it shows the page again, and
  // returning to the page must not move the focus.
  const pendingFocus = useRef<"heading" | "field" | null>(null);

  useEffect(() => {
    const target = pendingFocus.current;
    pendingFocus.current = null;
    if (target === "heading") {
      headingRef.current?.focus();
    } else if (target === "field") {
      fieldRef.current?.focus();
    }
  });

  async function submit(formData: FormData) {
    // From the form, not from state: a form sent before hydration is replayed
    // by React once the page hydrates, and then only the form has the text.
    // It goes into state at once, so an error doesn't clear the field.
    const value = formData.get(LIST_FIELD);
    const typed = typeof value === "string" ? value : "";
    dispatch({ type: "listSubmitted", text: typed });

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
        pendingFocus.current = "heading";
      } else {
        dispatch({ type: "listFailed", error: result.error });
        pendingFocus.current = "field";
      }
    });
  }

  function backToText() {
    dispatch({ type: "backToText" });
    pendingFocus.current = "heading";
  }

  function cancel() {
    request.cancel();
    dispatch({ type: "reset" });
  }

  const onReview = draft.step === "review";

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
          <ReviewStep rows={draft.rows} disclaimer={disclaimer} />
        ) : (
          <TypeStep
            text={draft.text}
            error={draft.listError}
            onTextChange={(text) => dispatch({ type: "textChanged", text })}
            onSignIn={() => dispatch({ type: "listErrorCleared" })}
            onSubmit={submit}
            fieldRef={fieldRef}
          />
        )}
      </main>
    </>
  );
}
