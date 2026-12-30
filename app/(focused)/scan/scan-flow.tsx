"use client";

import { useTranslations } from "next-intl";
import { startTransition, useEffect, useRef, useState } from "react";

import { formatIngredientList } from "@/lib/ingredients/format-list";
// Types only: the values live on the server.
import type { IngredientMatch } from "@/lib/ingredients/match-query";

import { matchList, type MatchListResult } from "./actions";
import { ReviewStep } from "./review-step";
import { ScanHeader } from "./scan-header";
import type { ScanErrorCode } from "./scan-error-text";
import { LIST_FIELD, TypeStep } from "./type-step";

type Step = "type" | "review";

const TOTAL_STEPS = 2;
const CANCELLED = Symbol("cancelled");

/**
 * Adding a product without a photo: type the list, then review it.
 *
 * Next.js: with Cache Components the router doesn't unmount a page on
 * navigation; it hides it with React <Activity> and keeps its state (up to
 * three routes). So the draft survives a look at the shelf and back, which is
 * what we want. It is dropped explicitly: by Cancel (and later by saving).
 */
export function ScanFlow({ disclaimer }: { disclaimer: string }) {
  const t = useTranslations("ScanPage");

  const [step, setStep] = useState<Step>("type");
  const [text, setText] = useState("");
  const [items, setItems] = useState<IngredientMatch[]>([]);
  const [error, setError] = useState<ScanErrorCode | null>(null);

  // Ends the request in flight from the client's side; see submit().
  const cancelRequest = useRef<(() => void) | null>(null);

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
    setText(typed);

    // A new promise for every request. Cancel resolves it, the race below
    // ends, and so does the form's pending state, without waiting for the
    // server. The server still answers; nobody listens.
    const cancelled = new Promise<typeof CANCELLED>((resolve) => {
      cancelRequest.current = () => resolve(CANCELLED);
    });

    let result: MatchListResult | typeof CANCELLED;
    try {
      // Next.js: a Server Action called like a function. Next sends a POST
      // with the serialized argument and returns the action's result.
      result = await Promise.race([matchList(typed), cancelled]);
    } catch {
      // Offline, or the server didn't answer: the call fails before any
      // code of ours runs on the server.
      result = { ok: false, error: "unexpected" };
    }

    if (result === CANCELLED) {
      return;
    }
    cancelRequest.current = null;

    // React: updates after an await are not part of the form's transition
    // unless wrapped again.
    startTransition(() => {
      if (result.ok) {
        setItems(result.items);
        setError(null);
        setStep("review");
        pendingFocus.current = "heading";
      } else {
        setError(result.error);
        pendingFocus.current = "field";
      }
    });
  }

  function backToList() {
    // Commas, not line breaks: see formatIngredientList.
    setText(formatIngredientList(items.map((item) => item.label)));
    setStep("type");
    pendingFocus.current = "heading";
  }

  function cancel() {
    cancelRequest.current?.();
    cancelRequest.current = null;
    setStep("type");
    setText("");
    setItems([]);
    setError(null);
  }

  function changeText(next: string) {
    setText(next);
    setError(null);
  }

  return (
    <>
      <ScanHeader
        title={step === "type" ? t("type.title") : t("review.title")}
        current={step === "type" ? 1 : 2}
        total={TOTAL_STEPS}
        onBack={step === "review" ? backToList : undefined}
        onCancel={cancel}
        headingRef={headingRef}
      />
      <main className="flex flex-1 flex-col">
        {step === "type" ? (
          <TypeStep
            text={text}
            error={error}
            onTextChange={changeText}
            onSignIn={() => setError(null)}
            onSubmit={submit}
            fieldRef={fieldRef}
          />
        ) : (
          <ReviewStep items={items} disclaimer={disclaimer} />
        )}
      </main>
    </>
  );
}
