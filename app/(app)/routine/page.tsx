import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { requireUser } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("RoutinePage");
  return { title: t("title") };
}

export default async function RoutinePage() {
  const t = await getTranslations("RoutinePage");

  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-page-title">{t("title")}</h1>
      {/* Session check inside <Suspense>: see the comment on /shelf. */}
      <Suspense
        fallback={
          <p aria-hidden className="text-muted-foreground">
            &nbsp;
          </p>
        }
      >
        <RoutineContent />
      </Suspense>
    </div>
  );
}

async function RoutineContent() {
  await requireUser("/routine");
  const tCommon = await getTranslations("Common");

  return <p className="text-muted-foreground">{tCommon("comingSoon")}</p>;
}
