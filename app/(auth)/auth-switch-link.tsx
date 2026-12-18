import Link from "next/link";
import type { ReactNode } from "react";

import { authPageHref, parseNextPath } from "@/lib/auth/next-path";

import type { AuthSearchParams } from "./next-path-field";

type AuthPage = "/sign-in" | "/sign-up";

/**
 * The link between sign-in and sign-up. Also the <Suspense> fallback of
 * AuthSwitchLink, so both render the same element and nothing jumps.
 */
export function SwitchLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline"
    >
      {children}
    </Link>
  );
}

/**
 * The switch link that keeps a valid `next`. Without one the link stays clean
 * ("/sign-up", not "/sign-up?next=%2Fshelf").
 */
export async function AuthSwitchLink({
  page,
  label,
  searchParams,
}: {
  page: AuthPage;
  label: string;
  searchParams: AuthSearchParams;
}) {
  const next = parseNextPath((await searchParams).next);
  const href = next === null ? page : authPageHref(page, next);

  return <SwitchLink href={href}>{label}</SwitchLink>;
}
