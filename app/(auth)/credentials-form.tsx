"use client";

import { useActionState, useEffect, useId, useRef } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
// Types only: a value import would put Zod into the client bundle.
import type { AuthErrorCode, AuthFormState } from "@/lib/auth/credentials";

// i18n: translated on the server and passed in as props, like
// IngredientSearch's labels, so this form needs no NextIntlClientProvider.
export interface CredentialsFormLabels {
  email: string;
  password: string;
  passwordHint?: string;
  submit: string;
  errors: Record<AuthErrorCode, string>;
}

interface CredentialsFormProps {
  // Next.js: a Server Action passed from a Server Component. Only a reference
  // crosses to the client; calling it POSTs the form to the server.
  action: (state: AuthFormState, formData: FormData) => Promise<AuthFormState>;
  labels: CredentialsFormLabels;
  passwordAutoComplete: "new-password" | "current-password";
}

const initialState: AuthFormState = { email: "" };

/** The email + password form shared by the sign-in and sign-up pages. */
export function CredentialsForm({
  action,
  labels,
  passwordAutoComplete,
}: CredentialsFormProps) {
  // React: useActionState keeps the action's last result as state. formAction
  // goes into <form action>; without JavaScript the browser posts the form and
  // Next.js renders the page with the returned state.
  const [state, formAction, isPending] = useActionState(action, initialState);

  const id = useId();
  const emailId = `${id}-email`;
  const emailErrorId = `${id}-email-error`;
  const passwordId = `${id}-password`;
  const passwordHintId = `${id}-password-hint`;
  const passwordErrorId = `${id}-password-error`;

  const emailError = state.fieldErrors?.email;
  const passwordError = state.fieldErrors?.password;

  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  // Every action returns a new state object, so this runs after each submit.
  // The initial state has no errors, so nothing is focused on the first
  // render. Focusing the first invalid field makes a screen reader announce
  // it together with its error (aria-describedby).
  useEffect(() => {
    if (state.fieldErrors?.email) {
      emailRef.current?.focus();
    } else if (state.fieldErrors?.password) {
      passwordRef.current?.focus();
    }
  }, [state]);
  const passwordDescribedBy =
    [labels.passwordHint && passwordHintId, passwordError && passwordErrorId]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    // noValidate: the browser's own bubbles speak the browser's language and
    // cover our messages. type="email" and required stay for keyboards,
    // autofill and assistive technology.
    <form action={formAction} noValidate className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Label htmlFor={emailId}>{labels.email}</Label>
        {/* React resets the form after an action, so the typed email comes
            back through the state. The password clears on purpose. */}
        <Input
          ref={emailRef}
          id={emailId}
          name="email"
          type="email"
          required
          autoComplete="username"
          defaultValue={state.email}
          aria-invalid={emailError ? true : undefined}
          aria-describedby={emailError ? emailErrorId : undefined}
        />
        {emailError && (
          <p id={emailErrorId} className="text-caption text-destructive">
            {labels.errors[emailError]}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor={passwordId}>{labels.password}</Label>
        <Input
          ref={passwordRef}
          id={passwordId}
          name="password"
          type="password"
          required
          autoComplete={passwordAutoComplete}
          aria-invalid={passwordError ? true : undefined}
          aria-describedby={passwordDescribedBy}
        />
        {labels.passwordHint && (
          <p id={passwordHintId} className="text-caption text-muted-foreground">
            {labels.passwordHint}
          </p>
        )}
        {passwordError && (
          <p id={passwordErrorId} className="text-caption text-destructive">
            {labels.errors[passwordError]}
          </p>
        )}
      </div>

      {state.formError && (
        <p role="alert" className="text-body text-destructive">
          {labels.errors[state.formError]}
        </p>
      )}

      <Button type="submit" size="lg" disabled={isPending}>
        {labels.submit}
      </Button>
    </form>
  );
}
