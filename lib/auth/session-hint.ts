// A hint for the public header: is this browser probably signed in? It decides
// only which navigation to show. It is never an access check: the pages check
// the session with requireUser(), and a wrong hint corrects itself after the
// next /api/session answer.
//
// React: the hint lives in this module, outside React state, so it survives
// navigation. Going from /shelf to /ingredients mounts a new header island;
// with state inside the island it would start at "unknown" and the tab bar
// would disappear until the request came back. A module variable plus
// useSyncExternalStore lets every island read the last known value at once.
//
// Client only: it is imported by Client Components, and the server reads the
// null snapshot. A full page load (sign-out does one) starts it from scratch.

import { useSyncExternalStore } from "react";

let hint: boolean | null = null;
const listeners = new Set<() => void>();
let pendingRefresh: Promise<void> | null = null;

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): boolean | null {
  return hint;
}

// The server never knows the session: rendering it would make the encyclopedia
// dynamic. Hydration starts from null, then switches to the client value.
function getServerSnapshot(): null {
  return null;
}

/** true or false once known, null before the first answer. */
export function useSessionHint(): boolean | null {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function setSessionHint(value: boolean): void {
  if (hint === value) {
    return;
  }
  hint = value;
  for (const listener of listeners) {
    listener();
  }
}

/**
 * Asks /api/session and stores the answer. Calls made while a request is in
 * flight share it. Any failure counts as signed out.
 */
export function refreshSessionHint(): void {
  if (pendingRefresh) {
    return;
  }
  pendingRefresh = fetch("/api/session", { cache: "no-store" })
    .then(async (response) => {
      if (!response.ok) {
        throw new Error(`/api/session answered ${response.status}`);
      }
      setSessionHint(isSignedIn(await response.json()));
    })
    .catch(() => {
      setSessionHint(false);
    })
    .finally(() => {
      pendingRefresh = null;
    });
}

// A hand-written check instead of Zod: one boolean field, and Zod would add
// its whole runtime to the client bundle of every public page.
function isSignedIn(body: unknown): boolean {
  return (
    typeof body === "object" &&
    body !== null &&
    "signedIn" in body &&
    body.signedIn === true
  );
}
