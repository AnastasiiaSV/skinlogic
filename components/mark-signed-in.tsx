"use client";

import { useEffect } from "react";

import { setSessionHint } from "@/lib/auth/session-hint";

/**
 * Tells the public header that the user is probably signed in, so the tab bar
 * stays when they go from an app page to the encyclopedia. Rendered by the
 * layouts of (app) and (focused). Not a check: those layouts never read the
 * session (requireUser() on each page does), so a fake cookie gets here too.
 * The public header corrects the hint from /api/session.
 */
export function MarkSignedIn() {
  useEffect(() => {
    setSessionHint(true);
  }, []);

  return null;
}
