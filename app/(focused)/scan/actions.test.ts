import { refresh } from "next/cache";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getSession } from "@/lib/auth/session";
import type { IngredientId, ProductId, UserId } from "@/lib/db/ids";
import { MAX_LIST_LENGTH, MAX_NAME_LENGTH } from "@/lib/ingredients/limits";
import {
  type IngredientMatch,
  matchIngredients,
} from "@/lib/ingredients/match-query";
import { createProduct } from "@/lib/products/save";

import { matchList, matchName, saveProduct } from "./actions";

// Factories, so no real module is loaded: they import server-only, and
// match-query and save open the database. vi.mock is hoisted above the imports.
vi.mock("@/lib/auth/session", () => ({ getSession: vi.fn() }));
vi.mock("@/lib/ingredients/match-query", () => ({ matchIngredients: vi.fn() }));
vi.mock("@/lib/products/save", () => ({ createProduct: vi.fn() }));
// refresh() works only inside a real Server Action request.
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

const session = { user: { id: "user-1" as UserId, email: "a@example.com" } };

function noData(label: string): IngredientMatch {
  return { label, ingredient: null };
}

const retinol: IngredientMatch = {
  label: "Retinol 0,3%",
  ingredient: {
    id: 7 as IngredientId,
    slug: "retinol",
    name: "Retinol",
    isNamedOnLabel: false,
    group: { kind: "activeClass", name: "Retinoids" },
  },
};

beforeEach(() => {
  vi.mocked(getSession).mockResolvedValue(session);
  vi.mocked(matchIngredients).mockImplementation(async (labels) =>
    labels.map(noData),
  );
  vi.mocked(createProduct).mockResolvedValue("product-1" as ProductId);
});

afterEach(() => {
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

const actions = [
  { name: "matchList", run: matchList },
  { name: "matchName", run: matchName },
];

describe.each(actions)("$name", ({ run }) => {
  it("does no work without a session", async () => {
    vi.mocked(getSession).mockResolvedValue(null);

    expect(await run("Aqua")).toEqual({ ok: false, error: "sessionExpired" });
    expect(matchIngredients).not.toHaveBeenCalled();
  });

  it("reports a failed session lookup as unexpected", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(getSession).mockRejectedValue(new Error("connection refused"));

    expect(await run("Aqua")).toEqual({ ok: false, error: "unexpected" });
    expect(log).toHaveBeenCalledOnce();
  });

  it("does not log what the user typed when matching fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    // Like a DrizzleQueryError, whose message repeats the query parameters.
    vi.mocked(matchIngredients).mockRejectedValue(
      new Error("Failed query: params: secret retinol serum"),
    );

    expect(await run("Secret Retinol Serum")).toEqual({
      ok: false,
      error: "unexpected",
    });
    expect(log).toHaveBeenCalledOnce();
    expect(JSON.stringify(log.mock.calls).toLowerCase()).not.toContain(
      "secret",
    );
  });
});

describe("matchList", () => {
  it.each([
    { value: 42, error: "listEmpty" },
    { value: " ,, . ", error: "listEmpty" },
    { value: "x".repeat(MAX_LIST_LENGTH + 1), error: "listTooLong" },
  ])("returns $error without matching", async ({ value, error }) => {
    expect(await matchList(value)).toEqual({ ok: false, error });
    expect(matchIngredients).not.toHaveBeenCalled();
  });

  it("matches the names in label order", async () => {
    vi.mocked(matchIngredients).mockResolvedValue([
      noData("Aqua"),
      retinol,
      noData("Glycerin"),
    ]);

    const result = await matchList("Aqua, Retinol 0,3%, Glycerin.");

    expect(matchIngredients).toHaveBeenCalledExactlyOnceWith([
      "Aqua",
      "Retinol 0,3%",
      "Glycerin",
    ]);
    expect(result).toEqual({
      ok: true,
      items: [noData("Aqua"), retinol, noData("Glycerin")],
    });
  });
});

describe("matchName", () => {
  it.each([
    { value: null, error: "nameEmpty" },
    { value: "*", error: "nameEmpty" },
    { value: "x".repeat(MAX_NAME_LENGTH + 1), error: "nameTooLong" },
  ])("returns $error without matching", async ({ value, error }) => {
    expect(await matchName(value)).toEqual({ ok: false, error });
    expect(matchIngredients).not.toHaveBeenCalled();
  });

  it("matches exactly one name, even with commas in it", async () => {
    const result = await matchName("  Parfum (Limonene, Linalool), Aqua ");

    expect(matchIngredients).toHaveBeenCalledExactlyOnceWith([
      "Parfum (Limonene, Linalool), Aqua",
    ]);
    expect(result).toEqual({
      ok: true,
      item: noData("Parfum (Limonene, Linalool), Aqua"),
    });
  });

  it("returns the match for the name", async () => {
    vi.mocked(matchIngredients).mockResolvedValue([retinol]);

    expect(await matchName("Retinol 0,3%")).toEqual({
      ok: true,
      item: retinol,
    });
  });
});

describe("saveProduct", () => {
  const product = {
    name: "Secret Night Serum",
    brand: "Acme",
    labels: ["Aqua", "Retinol 0,3%"],
  };

  it("saves nothing without a session", async () => {
    vi.mocked(getSession).mockResolvedValue(null);

    expect(await saveProduct(product)).toEqual({
      ok: false,
      error: "sessionExpired",
    });
    expect(createProduct).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("saves for the session's user and ignores ids and a hash in the input", async () => {
    const result = await saveProduct({
      ...product,
      userId: "user-2",
      ingredientsHash: "a".repeat(64),
      ingredientIds: [7, 8],
    });

    expect(result).toEqual({ ok: true });
    expect(createProduct).toHaveBeenCalledExactlyOnceWith("user-1", product);
  });

  it.each([
    { value: { ...product, name: " " }, error: "productNameEmpty" },
    { value: { ...product, labels: [] }, error: "listEmpty" },
    { value: { ...product, labels: ["Aqua", "aqua"] }, error: "listInvalid" },
    { value: "Secret Night Serum", error: "productNameEmpty" },
  ])("returns $error without saving", async ({ value, error }) => {
    expect(await saveProduct(value)).toEqual({ ok: false, error });
    expect(createProduct).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("reports a failed save as unexpected without logging what the user typed", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    // Like a DrizzleQueryError, whose message repeats the query parameters.
    vi.mocked(createProduct).mockRejectedValue(
      new Error("Failed query: params: Secret Night Serum, Acme, Retinol 0,3%"),
    );

    expect(await saveProduct(product)).toEqual({
      ok: false,
      error: "unexpected",
    });
    expect(log).toHaveBeenCalledOnce();
    const logged = JSON.stringify(log.mock.calls).toLowerCase();
    expect(logged).not.toContain("secret");
    expect(logged).not.toContain("retinol");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("refreshes the route once the product is saved", async () => {
    expect(await saveProduct(product)).toEqual({ ok: true });

    expect(refresh).toHaveBeenCalledOnce();
    expect(vi.mocked(refresh)).toHaveBeenCalledAfter(vi.mocked(createProduct));
  });
});
