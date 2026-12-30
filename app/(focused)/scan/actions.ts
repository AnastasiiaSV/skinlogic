"use server";

// Next.js: Server Actions are meant for mutations, and these two only read.
// They are actions anyway because the input is a whole ingredient list, too
// large for a URL; the caller must be signed in; and the result is per user
// and never cached, so a GET route would gain nothing from HTTP caching.
// The cost: the client runs Server Actions one at a time, not in parallel,
// which is fine for one list and one edited row at a time.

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

export type MatchListResult =
  | { ok: true; items: IngredientMatch[] }
  | { ok: false; error: ListErrorCode | "sessionExpired" | "unexpected" };

export type MatchNameResult =
  | { ok: true; item: IngredientMatch }
  | { ok: false; error: NameErrorCode | "sessionExpired" | "unexpected" };

// Both actions take `unknown`: an action is a public endpoint, and its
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
