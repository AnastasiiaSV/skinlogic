import { z } from "zod";

// Shared by the Better Auth config and the forms' Zod schemas, so the server
// and the form enforce the same limits. Length only, no composition rules:
// they push people towards predictable passwords.
export const PASSWORD_MIN_LENGTH = 8;
// Bounds the work of hashing a password sent by an attacker.
export const PASSWORD_MAX_LENGTH = 128;
// The longest address that fits the SMTP path limit (RFC 5321).
export const EMAIL_MAX_LENGTH = 254;

// i18n: the server returns codes, and the page turns them into text with t().
export const AUTH_ERROR_CODES = [
  "emailInvalid",
  "emailTaken",
  "passwordRequired",
  "passwordTooShort",
  "passwordTooLong",
  "invalidCredentials",
  "unexpected",
] as const;

export type AuthErrorCode = (typeof AUTH_ERROR_CODES)[number];

export type AuthFieldErrors = Partial<
  Record<"email" | "password", AuthErrorCode>
>;

export interface AuthFormState {
  // What the user typed, so the form can show it again after an error. The
  // password is never part of the state: it would travel back to the browser.
  email: string;
  fieldErrors?: AuthFieldErrors;
  formError?: AuthErrorCode;
}

// Every Zod message is an AuthErrorCode, so fieldErrorsFrom can pass it on.
const withCode = (code: AuthErrorCode) => ({ error: code });

// The string's own message covers a missing field (FormData.get returns null)
// and a File. Trimmed before the format check: z.email().trim() would check
// first and reject " a@b.co ".
const emailSchema = z
  .string(withCode("emailInvalid"))
  .trim()
  .max(EMAIL_MAX_LENGTH, withCode("emailInvalid"))
  .pipe(z.email(withCode("emailInvalid")));

// Passwords are never trimmed: spaces are valid password characters.
const passwordPresent = z
  .string(withCode("passwordRequired"))
  .min(1, withCode("passwordRequired"));

export const signUpSchema = z.object({
  email: emailSchema,
  password: passwordPresent
    .min(PASSWORD_MIN_LENGTH, withCode("passwordTooShort"))
    .max(PASSWORD_MAX_LENGTH, withCode("passwordTooLong")),
});

// No length rules: they apply to new passwords. A password that breaks them
// cannot match an account, and saying so would hint at the rules instead of
// just answering "wrong email or password".
export const signInSchema = z.object({
  email: emailSchema,
  password: passwordPresent,
});

function isAuthErrorCode(value: string): value is AuthErrorCode {
  return (AUTH_ERROR_CODES as readonly string[]).includes(value);
}

/** The first error of each field, which is the one the form shows. */
export function fieldErrorsFrom(error: z.ZodError): AuthFieldErrors {
  const errors: AuthFieldErrors = {};

  for (const issue of error.issues) {
    const field = issue.path[0];
    if (field !== "email" && field !== "password") {
      continue;
    }
    // A message that isn't one of our codes means the schema forgot one.
    errors[field] ??= isAuthErrorCode(issue.message)
      ? issue.message
      : "unexpected";
  }

  return errors;
}

/** Better Auth requires a name; sign-up asks only for the email. */
export function nameFromEmail(email: string): string {
  const at = email.indexOf("@");
  return at === -1 ? email : email.slice(0, at);
}
