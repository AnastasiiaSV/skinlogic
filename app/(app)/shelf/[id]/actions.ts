"use server";

import { refresh } from "next/cache";
import { redirect, RedirectType } from "next/navigation";

import { authPageHref } from "@/lib/auth/next-path";
import { safeErrorFields } from "@/lib/auth/safe-error";
import { getSession, type Session } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { deleteOwnedProduct } from "@/lib/products/delete";
import { parseProductId } from "@/lib/products/product-id";

export type DeleteProductState = { status: "idle" | "failed" };

/**
 * Deletes a product from the user's shelf. The page binds the product id
 * (deleteProduct.bind(null, id)) and the delete button runs the result
 * through useActionState. The previous state is not a parameter: the action
 * doesn't need it, and the extra arguments useActionState passes are ignored.
 *
 * The bound id is typed `unknown`. Next.js: arguments bound in a Server
 * Component are serialized into the page, and the browser sends them back
 * with every call; an action is a public endpoint that anyone can call with
 * any value. So the id is parsed like any other input.
 *
 * Never returns on success: it redirects. It returns "failed" only when the
 * session lookup or the delete throws.
 */
export async function deleteProduct(
  productId: unknown,
): Promise<DeleteProductState> {
  // A malformed id never reaches the database: Postgres would answer with an
  // error, not with zero rows.
  const id = parseProductId(productId);

  let session: Session | null;
  try {
    session = await getSession();
    if (session !== null && id !== null) {
      // The owner comes from the session only, never from the client.
      // Zero rows (already deleted, someone else's product) is not an error:
      // deleting twice is harmless, and a stranger learns nothing.
      await deleteOwnedProduct(db, session.user.id, id);
    }
  } catch (error) {
    // The error message of a failed query repeats its parameters; only safe
    // fields are logged.
    console.error("Deleting a product failed", safeErrorFields(error));
    return { status: "failed" };
  }

  // Next.js: redirect() works by throwing, so every call is outside the try,
  // where the catch can't mistake it for a failure.
  if (session === null) {
    redirect(authPageHref("/sign-in", id === null ? "/shelf" : `/shelf/${id}`));
  }

  // refresh() alone would re-render the current page, the product page, and
  // the user would see "Product not found" for the product they just
  // deleted. It is still needed: it drops the pages the client router keeps
  // for back and forward, so neither the shelf nor this product comes back
  // from memory with the deleted product on it.
  refresh();
  // Unlike saveProduct (ADR 0018), which returns a result because the client
  // must reset its draft before leaving, there is nothing to clean up here.
  // replace, not the default push: Back must not return to a deleted product.
  redirect("/shelf", RedirectType.replace);
}
