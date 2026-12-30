import Link from "next/link";
import { useTranslations } from "next-intl";

import { authPageHref } from "@/lib/auth/next-path";

import type { RequestErrorCode } from "./scan-error-text";

interface RequestAlertProps {
  error: RequestErrorCode;
  pending: boolean;
  /** Called when the user follows the sign-in link. */
  onSignIn: () => void;
}

/**
 * A failed request, as opposed to a problem with the text: the field is not
 * marked invalid. While a new request runs, a non-breaking space replaces the
 * message: the text coming back is a change in the live region, so the same
 * error is announced again (as in CredentialsForm).
 */
export function RequestAlert({ error, pending, onSignIn }: RequestAlertProps) {
  const t = useTranslations("ScanPage.errors");

  return (
    <div role="alert" className="flex flex-col gap-1 text-body">
      <p className="text-destructive">
        {pending
          ? "\u00a0"
          : error === "sessionExpired"
            ? t("sessionExpired")
            : t("unexpected")}
      </p>
      {error === "sessionExpired" && !pending && (
        <Link
          href={authPageHref("/sign-in", "/scan")}
          // After sign-in the user comes back here; the old message must not
          // be waiting for them.
          onNavigate={onSignIn}
          className="inline-flex min-h-11 items-center self-start text-primary underline underline-offset-4"
        >
          {t("signInLink")}
        </Link>
      )}
    </div>
  );
}
