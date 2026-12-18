import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { requireUser } from "@/lib/auth/session";

import { SignOutButton } from "./sign-out-button";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ShelfPage");
  return { title: t("title") };
}

export default async function ShelfPage() {
  const t = await getTranslations("ShelfPage");
  const tCommon = await getTranslations("Common");
  const tSignOut = await getTranslations("SignOutButton");

  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-page-title">{t("title")}</h1>
      {/* Next.js: requireUser reads the session cookie, which exists only per
          request. With Cache Components, reading it outside <Suspense> is a
          build error: the heading above is prerendered into the static shell,
          and only this part waits for the request. The fallback keeps the
          line's height, so nothing jumps when the email streams in. */}
      <div className="flex flex-col gap-3">
        <Suspense
          fallback={
            <p aria-hidden className="text-muted-foreground">
              &nbsp;
            </p>
          }
        >
          <SignedInAs />
        </Suspense>
        {/* In the static shell, not in SignedInAs: it needs no session data,
            and streamed content stays hidden without JavaScript, so there the
            button would never show. */}
        <SignOutButton
          labels={{ signOut: tSignOut("label"), failed: tSignOut("failed") }}
        />
      </div>
      <p className="text-muted-foreground">{tCommon("comingSoon")}</p>
    </div>
  );
}

async function SignedInAs() {
  const user = await requireUser("/shelf");
  const t = await getTranslations("ShelfPage");

  return (
    <p className="text-muted-foreground">
      {t("signedInAs", { email: user.email })}
    </p>
  );
}
