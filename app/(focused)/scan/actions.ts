"use server";

// Next.js: Server Actions are meant for mutations. saveProduct is one;
// matchList and matchName only read. They are actions anyway because the
// input is a whole ingredient list, too large for a URL; the caller must be
// signed in; and the result is per user and never cached, so a GET route
// would gain nothing from HTTP caching.
// The cost: the client runs Server Actions one at a time, not in parallel,
// which is fine for one list and one edited row at a time.

import { refresh } from "next/cache";

import { getSession } from "@/lib/auth/session";
import { safeErrorFields } from "@/lib/auth/safe-error";
import {
  type ListErrorCode,
  type NameErrorCode,
  parseListInput,
  parseNameInput,
} from "@/lib/ingredients/list-input";
import {
  type IngredientMatch,
  matchIngredients,
} from "@/lib/ingredients/match-query";
import {
  type ProductErrorCode,
  parseProductInput,
} from "@/lib/products/product-input";
import { createProduct } from "@/lib/products/save";

export type MatchListResult =
  | { ok: true; items: IngredientMatch[] }
  | { ok: false; error: ListErrorCode | "sessionExpired" | "unexpected" };

export type MatchNameResult =
  | { ok: true; item: IngredientMatch }
  | { ok: false; error: NameErrorCode | "sessionExpired" | "unexpected" };

export type SaveProductResult =
  | { ok: true }
  | { ok: false; error: ProductErrorCode | "sessionExpired" | "unexpected" };

// Every action takes `unknown`: an action is a public endpoint, and its
// TypeScript signature says nothing about what a client actually sends.
//
// The session is checked with getSession(), not requireUser(): a redirect to
// /sign-in would throw away the list the user has typed. The page keeps it and
// shows "sessionExpired" instead. Nothing here calls redirect(), so the catch
// can't swallow one.

/** Splits a pasted list into names and matches each to an ingredient. */
export async function matchList(text: unknown): Promise<MatchListResult> {
  try {
    if (!(await getSession())) {
      return { ok: false, error: "sessionExpired" };
    }

    const input = parseListInput(text);
    if (!input.ok) {
      return input;
    }

    return { ok: true, items: await matchIngredients(input.labels) };
  } catch (error) {
    // Only the error's name and codes: the message of a failed query holds
    // its parameters, i.e. the names the user typed.
    console.error("Matching a list failed", safeErrorFields(error));
    return { ok: false, error: "unexpected" };
  }
}

/**
 * Matches one name, edited or added in review. Not split: duplicates of other
 * rows are the client's concern, since the server doesn't know the draft.
 */
export async function matchName(name: unknown): Promise<MatchNameResult> {
  try {
    if (!(await getSession())) {
      return { ok: false, error: "sessionExpired" };
    }

    const input = parseNameInput(name);
    if (!input.ok) {
      return input;
    }

    const [item] = await matchIngredients([input.label]);
    // matchIngredients returns one entry per label.
    if (item === undefined) {
      throw new Error("matchIngredients returned no entry for one label");
    }
    return { ok: true, item };
  } catch (error) {
    console.error("Matching a name failed", safeErrorFields(error));
    return { ok: false, error: "unexpected" };
  }
}

/**
 * Saves the reviewed product to the signed-in user's shelf. Returns a result
 * instead of redirecting: the client resets the draft before it navigates.
 */
export async function saveProduct(input: unknown): Promise<SaveProductResult> {
  try {
    const session = await getSession();
    if (!session) {
      return { ok: false, error: "sessionExpired" };
    }

    // Only name, brand and labels are read. The owner comes from the session,
    // and the ingredient links and hash are worked out on the server, so ids
    // or a hash in the input can't attach the product to someone else or link
    // a name to an ingredient the server didn't match.
    const parsed = parseProductInput(input);
    if (!parsed.ok) {
      return parsed;
    }

    await createProduct(session.user.id, parsed.product);
  } catch (error) {
    // The product name and the names on the label stay out of the log.
    console.error("Saving a product failed", safeErrorFields(error));
    return { ok: false, error: "unexpected" };
  }

  // Next.js: outside the try, because the product is committed by now: an
  // error here must not be reported as a failed save, or the user would save
  // it again. refresh() re-renders the current route and drops the pages the
  // client router keeps for back and forward, so a shelf visited earlier is
  // fetched again instead of showing the list without this product. Not
  // updateTag(): no shelf data is cached on the server, there is no tag to
  // invalidate.
  refresh();
  return { ok: true };
}
