import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { signIn } from "../actions";
import { getAuthErrorMessages } from "../auth-error-messages";
import { AuthSwitchLink, SwitchLink } from "../auth-switch-link";
import {
  CredentialsForm,
  type CredentialsFormLabels,
} from "../credentials-form";
import { NextPathField } from "../next-path-field";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("SignInPage");
  return { title: t("title") };
}

// Next.js: searchParams is a Promise, passed on unawaited. Only the components
// that await it under <Suspense> depend on the request; the rest is the
// prerendered static shell. See the sign-up page.
export default async function SignInPage({
  searchParams,
}: PageProps<"/sign-in">) {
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
        hiddenFields={
          <Suspense>
            <NextPathField searchParams={searchParams} />
          </Suspense>
        }
      />
      <p className="text-muted-foreground">
        {t("noAccount")}{" "}
        <Suspense
          fallback={<SwitchLink href="/sign-up">{t("signUpLink")}</SwitchLink>}
        >
          <AuthSwitchLink
            page="/sign-up"
            label={t("signUpLink")}
            searchParams={searchParams}
          />
        </Suspense>
      </p>
    </div>
  );
}
