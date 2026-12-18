// Next.js: every export of a "use server" file becomes a Server Action, an
// endpoint the browser can POST to. So the file may export only async
// functions (and types); the forms' initial state lives in the form itself.
"use server";

import { isAPIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import {
  type AuthFormState,
  fieldErrorsFrom,
  nameFromEmail,
  signInSchema,
  signUpSchema,
} from "@/lib/auth/credentials";
import { safeNextPath } from "@/lib/auth/next-path";
import { safeErrorFields } from "@/lib/auth/safe-error";
import { getSession } from "@/lib/auth/session";

// signUp and signIn check no session: they are the only public Server Actions.
// signOut reads the session and does nothing without one. Every other action
// must check the session and data ownership.

function typedEmail(formData: FormData): string {
  const email = formData.get("email");
  return typeof email === "string" ? email : "";
}

export async function signUp(
  _previousState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  // Next.js: the action is a public endpoint, so its input is whatever the
  // client sends, not what our form renders. Zod checks it on the server.
  const email = typedEmail(formData);
  const parsed = signUpSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { email, fieldErrors: fieldErrorsFrom(parsed.error) };
  }

  try {
    // No headers: Better Auth then stores no IP or user agent with the
    // session, and we have no use for them. nextCookies() still sets the
    // session cookie, because the user is signed in right away.
    await auth.api.signUpEmail({
      body: {
        email: parsed.data.email,
        password: parsed.data.password,
        name: nameFromEmail(parsed.data.email),
      },
    });
  } catch (error) {
    if (
      isAPIError(error) &&
      error.body?.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"
    ) {
      return { email, fieldErrors: { email: "emailTaken" } };
    }
    console.error("Sign-up failed", safeErrorFields(error));
    return { email, formError: "unexpected" };
  }

  // Next.js: redirect() works by throwing. Inside the try, the catch above
  // would swallow it and report an error after a successful sign-up.
  // The `next` field comes from the client like any other input, whatever
  // value our form rendered, so it goes through safeNextPath again here.
  redirect(safeNextPath(formData.get("next")));
}

// Answers Better Auth gives for credentials that match no account. One message
// for all of them, so the form doesn't reveal whether an email is registered.
// PASSWORD_TOO_LONG comes before the lookup: such a password can't have been
// set at sign-up, so it is simply a wrong one.
const WRONG_CREDENTIALS = new Set([
  "INVALID_EMAIL_OR_PASSWORD",
  "PASSWORD_TOO_LONG",
]);

export async function signIn(
  _previousState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const email = typedEmail(formData);
  const parsed = signInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { email, fieldErrors: fieldErrorsFrom(parsed.error) };
  }

  try {
    await auth.api.signInEmail({ body: parsed.data });
  } catch (error) {
    if (isAPIError(error) && WRONG_CREDENTIALS.has(error.body?.code ?? "")) {
      return { email, formError: "invalidCredentials" };
    }
    console.error("Sign-in failed", safeErrorFields(error));
    return { email, formError: "unexpected" };
  }

  redirect(safeNextPath(formData.get("next")));
}

export type SignOutState = { status: "idle" | "signedOut" | "failed" };

// No parameters: SignOutButton calls it directly, and as a form action (without
// JavaScript) it gets the form data, which it doesn't need.
export async function signOut(): Promise<SignOutState> {
  // No session (signed out in another tab, the cookie is already gone): the
  // user is signed out either way, so this is success, not an error.
  if (!(await getSession())) {
    return { status: "signedOut" };
  }

  try {
    // Deletes the session row; nextCookies() clears the cookie. If the DELETE
    // fails, Better Auth only logs it and doesn't throw: the cookie is still
    // cleared and the user sees a normal sign-out, but the row stays valid
    // until it expires. Without the cookie it can't be used from this browser.
    await auth.api.signOut({ headers: await headers() });
  } catch (error) {
    console.error("Sign-out failed", safeErrorFields(error));
    return { status: "failed" };
  }

  // No redirect: the client reloads the page itself (see SignOutButton).
  // Without JavaScript the page renders again and requireUser() redirects.
  return { status: "signedOut" };
}
