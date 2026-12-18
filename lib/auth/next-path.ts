// The `next` parameter: where to send the user after sign-in or sign-up.
// No server-only and no import of ./index: proxy.ts imports this module, and
// pulling in the Better Auth instance would bundle the database client into it.

/** Pages that need a session. `next` may only point inside them. */
export const PROTECTED_PATHS = ["/shelf", "/scan", "/routine"] as const;

export const DEFAULT_NEXT_PATH = "/shelf";

const MAX_NEXT_LENGTH = 512;

// Any origin works as long as it can't be a real one: it only lets URL resolve
// `..` and tell us whether the value tried to leave it.
const PLACEHOLDER_ORIGIN = "http://n.invalid";

/**
 * A safe internal path from an untrusted `next` value, or null.
 *
 * `next` comes from the query string, so anyone can craft a sign-in link that
 * would otherwise send the user to an attacker's site after a real sign-in
 * (open redirect). Only paths under PROTECTED_PATHS pass; the hash is dropped.
 */
export function parseNextPath(value: unknown): string | null {
  // searchParams gives an array when the parameter is repeated.
  if (typeof value !== "string" || value.length > MAX_NEXT_LENGTH) {
    return null;
  }

  // "//host" and "/\host" are read by browsers as another host. Control
  // characters are dropped by the URL parser ("/\t/host" → "//host") and could
  // split a header.
  if (
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\") ||
    hasControlCharacter(value)
  ) {
    return null;
  }

  const url = new URL(value, PLACEHOLDER_ORIGIN);
  if (url.origin !== PLACEHOLDER_ORIGIN) {
    return null;
  }

  // pathname is already normalized: "/shelf/../sign-in" is "/sign-in" here.
  const { pathname, search } = url;
  const isProtected = PROTECTED_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );

  return isProtected ? pathname + search : null;
}

export function safeNextPath(value: unknown): string {
  return parseNextPath(value) ?? DEFAULT_NEXT_PATH;
}

export function authPageHref(
  page: "/sign-in" | "/sign-up",
  next: string,
): string {
  return `${page}?next=${encodeURIComponent(next)}`;
}

function hasControlCharacter(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) {
      return true;
    }
  }
  return false;
}
