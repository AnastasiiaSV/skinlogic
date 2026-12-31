import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getSession } from "@/lib/auth/session";
import type { UserId } from "@/lib/db/ids";
import { deleteOwnedProduct } from "@/lib/products/delete";

import { deleteProduct } from "./actions";

// Factories, so no real module is loaded: they import server-only, and
// lib/db and delete open the database. vi.mock is hoisted above the imports.
vi.mock("@/lib/auth/session", () => ({ getSession: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: { name: "db" } }));
vi.mock("@/lib/products/delete", () => ({ deleteOwnedProduct: vi.fn() }));
// refresh() works only inside a real Server Action request.
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
// Like the real redirect(), it throws, so nothing after it runs.
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new RedirectSignal(url);
  }),
  RedirectType: { push: "push", replace: "replace" },
}));

class RedirectSignal extends Error {
  constructor(readonly url: string) {
    super(`redirect to ${url}`);
  }
}

const productId = "3f2b8c1e-9a4d-4e7f-b6a2-1c5d8e9f0a7b";
const session = { user: { id: "user-1" as UserId, email: "a@example.com" } };

beforeEach(() => {
  vi.mocked(getSession).mockResolvedValue(session);
  vi.mocked(deleteOwnedProduct).mockResolvedValue(true);
});

afterEach(() => {
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

describe("deleteProduct", () => {
  it("deletes the product and replaces the page with the shelf", async () => {
    await expect(deleteProduct(productId)).rejects.toThrow(RedirectSignal);

    expect(deleteOwnedProduct).toHaveBeenCalledWith(
      expect.anything(),
      session.user.id,
      productId,
    );
    expect(refresh).toHaveBeenCalledOnce();
    expect(redirect).toHaveBeenCalledWith("/shelf", "replace");
  });

  it("refreshes before redirecting", async () => {
    await expect(deleteProduct(productId)).rejects.toThrow();

    const refreshOrder = vi.mocked(refresh).mock.invocationCallOrder[0];
    const redirectOrder = vi.mocked(redirect).mock.invocationCallOrder[0];
    expect(refreshOrder).toBeLessThan(redirectOrder ?? 0);
  });

  it("takes the user id from the session only", async () => {
    // Extra arguments a client might send are not read: the owner is never
    // a parameter of the action.
    const callWithExtras = deleteProduct as (
      ...args: unknown[]
    ) => Promise<unknown>;
    await expect(
      callWithExtras(productId, { userId: "user-2" }, "user-2"),
    ).rejects.toThrow();

    expect(deleteOwnedProduct).toHaveBeenCalledOnce();
    expect(vi.mocked(deleteOwnedProduct).mock.calls[0]?.[1]).toBe("user-1");
  });

  it("redirects to the shelf when nothing was deleted", async () => {
    // Already deleted, or someone else's product: the same as a success.
    vi.mocked(deleteOwnedProduct).mockResolvedValue(false);

    await expect(deleteProduct(productId)).rejects.toThrow(RedirectSignal);

    expect(refresh).toHaveBeenCalledOnce();
    expect(redirect).toHaveBeenCalledWith("/shelf", "replace");
  });

  it.each([
    { name: "a short string", value: "abc" },
    { name: "a number", value: 42 },
    { name: "undefined", value: undefined },
  ])("does not reach the database with $name as the id", async ({ value }) => {
    await expect(deleteProduct(value)).rejects.toThrow(RedirectSignal);

    expect(deleteOwnedProduct).not.toHaveBeenCalled();
    expect(redirect).toHaveBeenCalledWith("/shelf", "replace");
  });

  it("sends a signed-out user to sign in and back to the product", async () => {
    vi.mocked(getSession).mockResolvedValue(null);

    await expect(deleteProduct(productId)).rejects.toThrow(RedirectSignal);

    expect(deleteOwnedProduct).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
    expect(redirect).toHaveBeenCalledWith(
      `/sign-in?next=${encodeURIComponent(`/shelf/${productId}`)}`,
    );
  });

  it("sends a signed-out user with a malformed id back to the shelf", async () => {
    vi.mocked(getSession).mockResolvedValue(null);

    await expect(deleteProduct("abc")).rejects.toThrow(RedirectSignal);

    expect(redirect).toHaveBeenCalledWith(
      `/sign-in?next=${encodeURIComponent("/shelf")}`,
    );
  });

  it("reports a failed delete without refreshing or redirecting", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    // Like a DrizzleQueryError, whose message repeats the query parameters.
    vi.mocked(deleteOwnedProduct).mockRejectedValue(
      new Error("Failed query: params: Night Serum by Acme"),
    );

    expect(await deleteProduct(productId)).toEqual({ status: "failed" });

    expect(refresh).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledOnce();
    expect(JSON.stringify(log.mock.calls)).not.toContain("Night Serum");
  });

  it("reports a failed session lookup", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(getSession).mockRejectedValue(new Error("connection refused"));

    expect(await deleteProduct(productId)).toEqual({ status: "failed" });

    expect(deleteOwnedProduct).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });
});
