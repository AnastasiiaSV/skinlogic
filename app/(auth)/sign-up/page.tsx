import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { PASSWORD_MIN_LENGTH } from "@/lib/auth/credentials";

import { signUp } from "../actions";
import { getAuthErrorMessages } from "../auth-error-messages";
import {
  CredentialsForm,
  type CredentialsFormLabels,
} from "../credentials-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("SignUpPage");
  return { title: t("title") };
}

// Next.js: nothing here depends on the request, so the page is prerendered at
// build time. The form posts to the Server Action, which runs per request.
export default async function SignUpPage() {
  const t = await getTranslations("SignUpPage");
  const tForm = await getTranslations("AuthForm");

  const labels: CredentialsFormLabels = {
    email: tForm("email"),
    password: tForm("password"),
    passwordHint: t("passwordHint", { min: PASSWORD_MIN_LENGTH }),
    submit: t("submit"),
    errors: await getAuthErrorMessages(),
  };

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-page-title">{t("title")}</h1>
      <CredentialsForm
        action={signUp}
        labels={labels}
        passwordAutoComplete="new-password"
      />
      <p className="text-muted-foreground">
        {t("haveAccount")}{" "}
        <Link
          href="/sign-in"
          className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline"
        >
          {t("signInLink")}
        </Link>
      </p>
    </div>
  );
}
