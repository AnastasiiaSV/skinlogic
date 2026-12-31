import { useTranslations } from "next-intl";
import { type Ref, useId } from "react";
import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import { RequestAlert, useSignInAction } from "./request-alert";
import {
  isRequestError,
  type ScanErrorCode,
  useListErrorText,
} from "./scan-error-text";

/** The name the text travels under in the form's FormData. */
export const LIST_FIELD = "list";

interface TypeStepProps {
  text: string;
  error: ScanErrorCode | null;
  onTextChange: (text: string) => void;
  onSignIn: () => void;
  // React: a function in <form action>. React runs it in a transition, and
  // useFormStatus below reports that transition as pending.
  onSubmit: (formData: FormData) => Promise<void>;
  fieldRef: Ref<HTMLTextAreaElement>;
}

/** Step 1: paste or type the list. */
export function TypeStep(props: TypeStepProps) {
  return (
    // noValidate: errors come from the server as codes, in our own words.
    <form action={props.onSubmit} noValidate className="flex flex-1 flex-col">
      <TypeStepFields {...props} />
    </form>
  );
}

// A separate component because useFormStatus reads the nearest parent <form>:
// called in TypeStep itself, it would find none.
function TypeStepFields({
  text,
  error,
  onTextChange,
  onSignIn,
  fieldRef,
}: TypeStepProps) {
  const t = useTranslations("ScanPage");
  const errorText = useListErrorText();
  const { pending } = useFormStatus();
  const tErrors = useTranslations("ScanPage.errors");
  const signInAction = useSignInAction(onSignIn);

  // Hidden pages stay in the DOM (see ScanFlow), so ids come from useId:
  // a fixed id could point a label at a field on another page.
  const id = useId();
  const fieldId = `${id}-list`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;

  const inputError = error !== null && !isRequestError(error) ? error : null;
  const describedBy = inputError ? `${hintId} ${errorId}` : hintId;

  return (
    <>
      <div className="mx-auto flex w-full max-w-160 flex-1 flex-col gap-2 px-page py-6">
        <Label htmlFor={fieldId}>{t("type.label")}</Label>
        <p id={hintId} className="text-caption text-muted-foreground">
          {t("type.hint")}
        </p>
        {/* No maxLength: the browser would cut a long paste without a word,
            and a cut list can miss an active. The server checks the length
            and the error says so, with the whole text still here. */}
        <Textarea
          ref={fieldRef}
          id={fieldId}
          name={LIST_FIELD}
          value={text}
          onChange={(event) => onTextChange(event.target.value)}
          readOnly={pending}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          aria-invalid={inputError ? true : undefined}
          aria-describedby={describedBy}
          className="max-h-[60dvh] min-h-48"
        />
        {inputError && (
          <p id={errorId} className="text-caption text-destructive">
            {errorText(inputError)}
          </p>
        )}
        {error !== null && isRequestError(error) && (
          <RequestAlert
            message={tErrors(error)}
            pending={pending}
            action={error === "sessionExpired" ? signInAction : undefined}
          />
        )}
      </div>

      {/* Sticky, not fixed: it stays in the flow, so it never covers the end
          of the field, and it sticks to the bottom of the screen while the
          field is taller than the screen. */}
      <div className="sticky bottom-0 border-t bg-card pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto w-full max-w-160 px-page py-3">
          <Button type="submit" size="lg" disabled={pending} className="w-full">
            {pending ? t("type.submitting") : t("type.submit")}
          </Button>
        </div>
      </div>
    </>
  );
}
