import "server-only";

import { getTranslations } from "next-intl/server";

import {
  type AuthErrorCode,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from "@/lib/auth/credentials";

/** The text for every code the auth actions can return, for both pages. */
export async function getAuthErrorMessages(): Promise<
  Record<AuthErrorCode, string>
> {
  const t = await getTranslations("AuthForm.errors");

  // Spelled out rather than built from the codes in a loop: each message has
  // its own ICU arguments, and only literal keys let t() type-check them.
  return {
    emailInvalid: t("emailInvalid"),
    emailTaken: t("emailTaken"),
    passwordRequired: t("passwordRequired"),
    passwordTooShort: t("passwordTooShort", { min: PASSWORD_MIN_LENGTH }),
    passwordTooLong: t("passwordTooLong", { max: PASSWORD_MAX_LENGTH }),
    invalidCredentials: t("invalidCredentials"),
    unexpected: t("unexpected"),
  };
}
