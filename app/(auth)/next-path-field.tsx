import { redirect } from "next/navigation";

import { safeNextPath } from "@/lib/auth/next-path";
import { getSession } from "@/lib/auth/session";

/** The search params of /sign-in and /sign-up: the same shape for both. */
export type AuthSearchParams = PageProps<"/sign-in">["searchParams"];

/**
 * The hidden `next` field of the sign-in and sign-up forms. The action reads
 * it and redirects there after success.
 *
 * Without JavaScript `next` is lost: this component streams in after the
 * static shell, and only a script moves streamed content into the form. The
 * form then posts without the field, and the action falls back to /shelf.
 */
export async function NextPathField({
  searchParams,
}: {
  searchParams: AuthSearchParams;
}) {
  const next = safeNextPath((await searchParams).next);

  // A real session, not just the cookie that proxy.ts looks at. With a fake
  // cookie getSession() returns null, so the form shows. A cookie check here
  // would loop: this page → next, requireUser() there → back to /sign-in.
  if (await getSession()) {
    redirect(next);
  }

  return <input type="hidden" name="next" value={next} />;
}
