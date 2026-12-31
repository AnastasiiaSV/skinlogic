import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { getSession, requireUser } from "@/lib/auth/session";
import { groupComposition } from "@/lib/products/composition-groups";
import { summarizeComposition } from "@/lib/products/composition-summary";
import { parseProductId } from "@/lib/products/product-id";
import { getProduct } from "@/lib/products/queries";

import { deleteProduct } from "./actions";
import { CompositionSection } from "./composition-section";
import { DeleteProductButton } from "./delete-product-button";

type Params = PageProps<"/shelf/[id]">["params"];

// Next.js: the title needs the session and the product, so this metadata is
// per request. It is allowed because the page body also streams per-request
// content inside <Suspense>; Next then streams the <title> alongside it.
export async function generateMetadata({
  params,
}: PageProps<"/shelf/[id]">): Promise<Metadata> {
  const t = await getTranslations("ProductPage");
  const product = await findProductForMetadata(params);
  return { title: product?.name ?? t("fallbackTitle") };
}

// No redirect and no notFound() here: metadata only picks a title. The page
// body decides between the product, the sign-in redirect and the 404.
async function findProductForMetadata(params: Params) {
  const productId = parseProductId((await params).id);
  if (productId === null) {
    return null;
  }
  const session = await getSession();
  if (session === null) {
    return null;
  }
  // The same call as in the page body: getProduct is wrapped in React cache(),
  // so both share one database query within this render.
  return getProduct(session.user.id, productId);
}

export default async function ProductPage({
  params,
}: PageProps<"/shelf/[id]">) {
  const t = await getTranslations("ProductPage");

  return (
    <div className="flex flex-col gap-4">
      <Link
        href="/shelf"
        className="inline-flex min-h-11 items-center self-start rounded-lg text-body text-primary underline underline-offset-4"
      >
        {t("backToShelf")}
      </Link>
      {/* Next.js: params of a route without generateStaticParams and the session
          cookie both exist only per request, so they are read inside this
          boundary; the link above is prerendered into the static shell.

          Because the shell is already sent when ProductDetails runs, notFound()
          here cannot change the status code: the response stays 200, and Next
          adds <meta name="robots" content="noindex"> along with not-found.tsx.
          Accepted: the page is behind sign-in, so crawlers never reach it, and
          the visitor sees the same 404 page either way. */}
      <Suspense fallback={<ProductSkeleton label={t("loading")} />}>
        <ProductDetails params={params} />
      </Suspense>
    </div>
  );
}

async function ProductDetails({ params }: { params: Params }) {
  // A malformed id never reaches Postgres, which would answer with an error
  // rather than with no rows.
  const productId = parseProductId((await params).id);
  if (productId === null) {
    notFound();
  }

  const user = await requireUser(`/shelf/${productId}`);

  // Someone else's product returns null, like a missing one: both are a 404,
  // so the page doesn't reveal which ids exist.
  const product = await getProduct(user.id, productId);
  if (product === null) {
    notFound();
  }

  const [t, tShell] = await Promise.all([
    getTranslations("ProductPage"),
    getTranslations("Shell"),
  ]);
  const groups = groupComposition(product.ingredients);
  // The same summary as the shelf card, so both show the same counts.
  const { ingredientCount, noDataCount } = summarizeComposition(
    product.ingredients,
  );

  return (
    <article className="flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-page-title wrap-break-word">{product.name}</h1>
        {product.brand !== null && (
          <p className="text-body wrap-break-word text-muted-foreground">
            {product.brand}
          </p>
        )}
        <p className="pt-2 text-body">
          {t("ingredientCount", { count: ingredientCount })}
          {noDataCount > 0 && <> {t("noDataCount", { count: noDataCount })}</>}
        </p>
      </header>

      {groups.map((group) => (
        <CompositionSection key={group.code} group={group} />
      ))}

      {/* Next.js: bind() fixes the first argument of the Server Action. The
          bound id is serialized into the page and sent back with the call,
          so the action still parses it. */}
      <DeleteProductButton
        action={deleteProduct.bind(null, productId)}
        labels={{
          trigger: t("delete.trigger"),
          title: t("delete.title", { name: product.name }),
          description: t("delete.description"),
          cancel: t("delete.cancel"),
          confirm: t("delete.confirm"),
          pending: t("delete.pending"),
          failed: t("delete.failed"),
        }}
      />

      <p className="text-caption text-muted-foreground">
        {tShell("disclaimer")}
      </p>
    </article>
  );
}

function ProductSkeleton({ label }: { label: string }) {
  return (
    <div role="status" className="flex flex-col gap-3">
      <span className="sr-only">{label}</span>
      <div
        aria-hidden
        className="h-9 w-2/3 animate-pulse rounded-lg bg-muted"
      />
      <div
        aria-hidden
        className="h-5 w-1/3 animate-pulse rounded-lg bg-muted"
      />
      <div
        aria-hidden
        className="mt-6 h-48 animate-pulse rounded-xl bg-muted"
      />
    </div>
  );
}
