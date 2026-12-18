import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { PASSWORD_MIN_LENGTH } from "@/lib/auth/credentials";

import { signUp } from "../actions";
import { getAuthErrorMessages } from "../auth-error-messages";
import { AuthSwitchLink, SwitchLink } from "../auth-switch-link";
import {
  CredentialsForm,
  type CredentialsFormLabels,
} from "../credentials-form";
import { NextPathField } from "../next-path-field";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("SignUpPage");
  return { title: t("title") };
}

// Next.js: the heading, the form fields and the button are prerendered at
// build time into the static shell. Only the hidden `next` field and the
// switch link read searchParams, so only they wait for the request, each in
// its own <Suspense>. searchParams is a Promise: awaiting it here would make
// the whole page dynamic, so it is passed on unawaited. The form posts to the
// Server Action, which runs per request.
export default async function SignUpPage({
  searchParams,
}: PageProps<"/sign-up">) {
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
        hiddenFields={
          <Suspense>
            <NextPathField searchParams={searchParams} />
          </Suspense>
        }
      />
      <p className="text-muted-foreground">
        {t("haveAccount")}{" "}
        <Suspense
          fallback={<SwitchLink href="/sign-in">{t("signInLink")}</SwitchLink>}
        >
          <AuthSwitchLink
            page="/sign-in"
            label={t("signInLink")}
            searchParams={searchParams}
          />
        </Suspense>
      </p>
    </div>
  );
}
