import { useTranslations } from "next-intl";
import { type KeyboardEvent, type RefObject, useId, useState } from "react";
import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { RequestAlert, useSignInAction } from "./request-alert";
import {
  type EditorErrorCode,
  isRequestError,
  useNameErrorText,
} from "./scan-error-text";

interface NameEditorProps {
  /** The row's current name; empty when adding a row. */
  initialName: string;
  /**
   * Checks and matches the name. Resolves to an error to show, or to null when
   * the flow has handled it: the row is updated, or the request was cancelled.
   * Either way the flow closes the editor, so there is nothing left to do here.
   */
  onSubmit: (name: string) => Promise<EditorErrorCode | null>;
  onCancel: () => void;
  /** Only for an existing row. */
  onRemove?: () => void;
  inputRef: RefObject<HTMLInputElement | null>;
  /**
   * An element outside the editor that describes the field: the save alert
   * saying "Finish editing the ingredient first". The flow moves the focus
   * here each time, and the description is read with the field, even when
   * the alert's text is the same as last time and so isn't announced again.
   */
  describedBy?: string;
}

/** Edits one row's name, or adds a row. One form for both. */
export function NameEditor({ onCancel, ...props }: NameEditorProps) {
  const [name, setName] = useState(props.initialName);
  const [error, setError] = useState<EditorErrorCode | null>(null);

  async function submit() {
    // The Done button that had the focus is disabled while the request runs,
    // which would drop the focus to <body>, where Escape doesn't reach this
    // form. The field is only read-only, so it keeps the focus.
    props.inputRef.current?.focus();
    const result = await props.onSubmit(name);
    if (result !== null) {
      setError(result);
      // Here, not in the flow's focus effect: only this component re-renders.
      props.inputRef.current?.focus();
    }
  }

  // Escape is Cancel, also while the request runs: Cancel abandons it.
  function handleKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onCancel();
    }
  }

  return (
    <form
      action={submit}
      onKeyDown={handleKeyDown}
      noValidate
      // In a row the form is a flex item of the <li>: without flex-1 it
      // shrinks to its content and Remove can't reach the right edge.
      className="flex min-w-0 flex-1 flex-col gap-2"
    >
      <NameEditorFields
        {...props}
        name={name}
        error={error}
        onNameChange={(next) => {
          setName(next);
          setError(null);
        }}
        onSignIn={() => setError(null)}
        onCancel={onCancel}
      />
    </form>
  );
}

interface NameEditorFieldsProps extends Omit<NameEditorProps, "onSubmit"> {
  name: string;
  error: EditorErrorCode | null;
  onNameChange: (name: string) => void;
  onSignIn: () => void;
}

// A separate component because useFormStatus reads the nearest parent <form>.
function NameEditorFields({
  name,
  error,
  onNameChange,
  onSignIn,
  onCancel,
  onRemove,
  inputRef,
  describedBy,
}: NameEditorFieldsProps) {
  const t = useTranslations("ScanPage.editor");
  const errorText = useNameErrorText();
  const { pending } = useFormStatus();
  const tErrors = useTranslations("ScanPage.errors");
  const signInAction = useSignInAction(onSignIn);

  const id = useId();
  const fieldId = `${id}-name`;
  const errorId = `${id}-error`;
  const inputError = error !== null && !isRequestError(error) ? error : null;

  return (
    <>
      <Label htmlFor={fieldId}>{t("label")}</Label>
      {/* No maxLength, as on step 1: the server checks the length. */}
      <Input
        ref={inputRef}
        id={fieldId}
        value={name}
        onChange={(event) => onNameChange(event.target.value)}
        readOnly={pending}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        enterKeyHint="done"
        aria-invalid={inputError ? true : undefined}
        aria-describedby={
          [inputError ? errorId : null, describedBy]
            .filter((value) => value != null)
            .join(" ") || undefined
        }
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
      <div className="flex flex-wrap gap-2">
        {/* "Done", not "Save": nothing is written to the database yet. */}
        <Button type="submit" disabled={pending}>
          {pending ? t("checking") : t("done")}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          {t("cancel")}
        </Button>
        {onRemove && (
          <Button
            type="button"
            variant="destructive"
            onClick={onRemove}
            disabled={pending}
            className="ml-auto"
          >
            {t("remove")}
          </Button>
        )}
      </div>
    </>
  );
}
