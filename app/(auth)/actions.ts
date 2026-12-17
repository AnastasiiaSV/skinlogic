// Next.js: every export of a "use server" file becomes a Server Action, an
// endpoint the browser can POST to. So the file may export only async
// functions (and types); the forms' initial state lives in the form itself.
"use server";

import { isAPIError } from "better-auth/api";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import {
  type AuthFormState,
  fieldErrorsFrom,
  nameFromEmail,
  signUpSchema,
} from "@/lib/auth/credentials";

// No session check: sign-up and sign-in are the only public Server Actions.
// Everything else must check the session and data ownership itself.
export async function signUp(
  _previousState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  // Next.js: the action is a public endpoint, so its input is whatever the
  // client sends, not what our form renders. Zod checks it on the server.
  const typedEmail = formData.get("email");
  const email = typeof typedEmail === "string" ? typedEmail : "";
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
    console.error("Sign-up failed", error);
    return { email, formError: "unexpected" };
  }

  // Next.js: redirect() works by throwing. Inside the try, the catch above
  // would swallow it and report an error after a successful sign-up.
  redirect("/shelf");
}
