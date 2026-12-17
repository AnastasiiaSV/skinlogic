import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { signIn } from "../actions";
import { getAuthErrorMessages } from "../auth-error-messages";
import {
  CredentialsForm,
  type CredentialsFormLabels,
} from "../credentials-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("SignInPage");
  return { title: t("title") };
}

export default async function SignInPage() {
  const t = await getTranslations("SignInPage");
  const tForm = await getTranslations("AuthForm");

  // No password hint: the length rules are for new passwords.
  const labels: CredentialsFormLabels = {
    email: tForm("email"),
    password: tForm("password"),
    submit: t("submit"),
    errors: await getAuthErrorMessages(),
  };

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-page-title">{t("title")}</h1>
      <CredentialsForm
        action={signIn}
        labels={labels}
        passwordAutoComplete="current-password"
      />
      <p className="text-muted-foreground">
        {t("noAccount")}{" "}
        <Link
          href="/sign-up"
          className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline"
        >
          {t("signUpLink")}
        </Link>
      </p>
    </div>
  );
}
