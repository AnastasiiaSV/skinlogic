import { describe, expect, it } from "vitest";

import {
  authPageHref,
  parseNextPath,
  safeNextPath,
} from "@/lib/auth/next-path";

describe("parseNextPath", () => {
  it.each([
    ["/scan", "/scan"],
    ["/shelf", "/shelf"],
    ["/routine", "/routine"],
    ["/shelf/1?x=1", "/shelf/1?x=1"],
    ["/scan#x", "/scan"],
    ["/shelf/../scan", "/scan"],
  ])("accepts %j as %j", (value, expected) => {
    expect(parseNextPath(value)).toBe(expected);
  });

  it.each([
    // Another host.
    ["protocol-relative", "//evil.com"],
    ["backslash", "/\\evil.com"],
    ["absolute URL", "https://evil.com"],
    ["javascript: URL", "javascript:alert(1)"],
    ["tab dropped by the URL parser", "/\t/evil.com"],
    ["dot segments to an empty segment", "/shelf/..//evil.com"],
    // Internal, but not a protected page.
    ["dot segments out of the prefix", "/shelf/../sign-in"],
    ["encoded dot segments", "/shelf/%2e%2e/sign-in"],
    ["prefix without a slash", "/shelfie"],
    ["auth page", "/sign-in"],
    ["root", "/"],
    ["encoded slash", "/%2f/evil.com"],
    // Header splitting.
    ["CRLF", "/shelf\r\nX: y"],
    ["DEL", "/shelf\u007f"],
    // Not a usable string.
    ["array from a repeated parameter", ["/scan"]],
    ["null", null],
    ["undefined", undefined],
    ["empty string", ""],
    ["over 512 characters", `/shelf/${"a".repeat(593)}`],
  ])("rejects %s", (_, value) => {
    expect(parseNextPath(value)).toBeNull();
  });

  it("accepts exactly 512 characters", () => {
    const value = `/shelf/${"a".repeat(505)}`;
    expect(value).toHaveLength(512);
    expect(parseNextPath(value)).toBe(value);
  });
});

describe("safeNextPath", () => {
  it("falls back to /shelf", () => {
    expect(safeNextPath(undefined)).toBe("/shelf");
    expect(safeNextPath("//evil.com")).toBe("/shelf");
  });

  it("keeps a safe path", () => {
    expect(safeNextPath("/routine?day=am")).toBe("/routine?day=am");
  });
});

describe("authPageHref", () => {
  it("encodes the path and its query as one parameter", () => {
    expect(authPageHref("/sign-in", "/shelf?a=1&b=2")).toBe(
      "/sign-in?next=%2Fshelf%3Fa%3D1%26b%3D2",
    );
  });
});
