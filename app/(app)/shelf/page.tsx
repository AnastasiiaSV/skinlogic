import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { requireUser } from "@/lib/auth/session";
import { getShelfProducts } from "@/lib/products/queries";

import { SignOutButton } from "./sign-out-button";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ShelfPage");
  return { title: t("title") };
}

export default async function ShelfPage() {
  const t = await getTranslations("ShelfPage");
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
      {/* A separate boundary from SignedInAs: the list may take longer, and
          the email shouldn't wait for it. Both call requireUser, but
          getSession is deduplicated within one render: one session lookup. */}
      <Suspense fallback={null}>
        <ShelfList />
      </Suspense>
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

async function ShelfList() {
  // The user id comes from the session, never from the URL or the client.
  const user = await requireUser("/shelf");
  const products = await getShelfProducts(user.id);
  const t = await getTranslations("ShelfPage");

  if (products.length === 0) {
    return (
      <div className="flex flex-col gap-1 pt-4">
        <p className="text-body">{t("empty")}</p>
        <Link
          href="/scan"
          className="inline-flex min-h-11 items-center self-start text-primary underline underline-offset-4"
        >
          {t("addProduct")}
        </Link>
      </div>
    );
  }

  return (
    <ul className="mt-4 divide-y rounded-xl border bg-card">
      {products.map((product) => (
        // The card's rounded corners also clip the hover background of the
        // first and last link. Not overflow-hidden: it would cut off the
        // focus outline, which sits outside the link.
        <li
          key={product.id}
          className="first:*:rounded-t-xl last:*:rounded-b-xl"
        >
          <Link
            href={`/shelf/${product.id}`}
            className="flex min-h-11 flex-col gap-0.5 px-4 py-3 hover:bg-muted"
          >
            <span className="text-body font-medium wrap-break-word">
              {product.name}
            </span>
            {product.brand !== null && (
              <span className="text-caption wrap-break-word text-muted-foreground">
                {product.brand}
              </span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}
