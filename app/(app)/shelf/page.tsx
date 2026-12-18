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

  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-page-title">{t("title")}</h1>
      {/* Next.js: requireUser reads the session cookie, which exists only per
          request. With Cache Components, reading it outside <Suspense> is a
          build error: the heading above is prerendered into the static shell,
          and only this part waits for the request. The fallback has the
          same layout: a line of text and a 44px (h-11) block in place of the
          button, so nothing jumps when the email and the button stream in. */}
      <Suspense
        fallback={
          <div aria-hidden className="flex flex-col gap-3">
            <p className="text-muted-foreground">&nbsp;</p>
            <div className="h-11" />
          </div>
        }
      >
        <SignedInAs />
      </Suspense>
      <p className="text-muted-foreground">{tCommon("comingSoon")}</p>
    </div>
  );
}

async function SignedInAs() {
  const user = await requireUser("/shelf");
  const t = await getTranslations("ShelfPage");
  const tSignOut = await getTranslations("SignOutButton");

  return (
    <div className="flex flex-col gap-3">
      <p className="text-muted-foreground">
        {t("signedInAs", { email: user.email })}
      </p>
      <SignOutButton
        labels={{ signOut: tSignOut("label"), failed: tSignOut("failed") }}
      />
    </div>
  );
}
