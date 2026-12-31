import Link from "next/link";
import { useTranslations } from "next-intl";

import { authPageHref } from "@/lib/auth/next-path";

/** A link that offers a way out of the error. */
export interface AlertAction {
  href: string;
  label: string;
  /** Runs only for a client-side navigation by the link. */
  onNavigate?: () => void;
}

interface RequestAlertProps {
  id?: string;
  message: string;
  pending: boolean;
  action?: AlertAction;
}

/**
 * A failed request, as opposed to a problem with the text: no field is
 * marked invalid. While a new request runs, a non-breaking space replaces the
 * message: the text coming back is a change in the live region, so the same
 * error is announced again (as in CredentialsForm).
 */
export function RequestAlert({
  id,
  message,
  pending,
  action,
}: RequestAlertProps) {
  return (
    <div id={id} role="alert" className="flex flex-col gap-1 text-body">
      <p className="text-destructive">{pending ? "\u00a0" : message}</p>
      {action && !pending && (
        <Link
          href={action.href}
          onNavigate={action.onNavigate}
          className="inline-flex min-h-11 items-center self-start text-primary underline underline-offset-4"
        >
          {action.label}
        </Link>
      )}
    </div>
  );
}

/**
 * The way back after "sessionExpired": sign in, then return to /scan, where
 * the draft is still kept. `onNavigate` clears the message, so it isn't
 * waiting for the user when they come back.
 */
export function useSignInAction(onNavigate: () => void): AlertAction {
  const t = useTranslations("ScanPage.errors");
  return {
    href: authPageHref("/sign-in", "/scan"),
    label: t("signInLink"),
    onNavigate,
  };
}
