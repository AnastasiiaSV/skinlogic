import { useRef } from "react";

export const CANCELLED = Symbol("cancelled");

/** What a failed call turns into; both scan actions can return it. */
type Unexpected = { ok: false; error: "unexpected" };
const UNEXPECTED: Unexpected = { ok: false, error: "unexpected" };

/**
 * Runs one Server Action call at a time that the user can abandon.
 *
 * A Server Action can't be aborted: the server answers anyway. So cancel()
 * resolves a promise that races the call, the caller gets CANCELLED at once,
 * and the late answer is ignored. That also ends the pending state of the
 * form that started the call, without waiting for the server.
 */
export function useCancellableRequest() {
  const cancelCurrent = useRef<(() => void) | null>(null);

  async function run<T>(
    request: () => Promise<T>,
  ): Promise<T | Unexpected | typeof CANCELLED> {
    // A new promise for every call: cancelling one never touches the next.
    let cancelThis = () => {};
    const cancelled = new Promise<typeof CANCELLED>((resolve) => {
      cancelThis = () => resolve(CANCELLED);
    });
    cancelCurrent.current = cancelThis;

    try {
      return await Promise.race([request(), cancelled]);
    } catch {
      // Offline, or the server didn't answer: the call fails before any of
      // our code runs on the server.
      return UNEXPECTED;
    } finally {
      if (cancelCurrent.current === cancelThis) {
        cancelCurrent.current = null;
      }
    }
  }

  function cancel() {
    cancelCurrent.current?.();
    cancelCurrent.current = null;
  }

  return { run, cancel };
}
