import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { requireUser } from "@/lib/auth/session";

import { ScanFlow } from "./scan-flow";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ScanPage");
  return { title: t("title") };
}

export default async function ScanPage() {
  const t = await getTranslations("Shell");

  return (
    <>
      {/* Next.js: the session check needs the request, so it waits inside
          <Suspense>, while the flow is prerendered into the static shell: it
          holds no user data, and each Server Action it calls checks the
          session itself. The check renders nothing; without a session it
          redirects to /sign-in. */}
      <Suspense fallback={null}>
        <SessionCheck />
      </Suspense>
      {/* Translated here: the provider doesn't carry the Shell namespace. */}
      <ScanFlow disclaimer={t("disclaimer")} />
    </>
  );
}

async function SessionCheck() {
  await requireUser("/scan");
  return null;
}
