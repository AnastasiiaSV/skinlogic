import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";

import { authPageHref } from "@/lib/auth/next-path";

// Next.js: proxy (called middleware before Next 16) runs on the server before
// routing, for every request the matcher selects: a full page load, and also
// the RSC request the client router sends on <Link> navigation and prefetch.
// So a signed-out user gets a real 307 to /sign-in before any page renders,
// instead of a 200 that redirects in the browser once requireUser() runs.
//
// It is a UX shortcut, not the security check. It only looks for the session
// cookie, without a database query, so a fake or expired cookie passes. Every
// page and Server Action checks the session itself with requireUser().
export function proxy(request: NextRequest) {
  // Next.js: a Server Action is a POST to the current page's URL. If the cookie
  // is gone (signed out in another tab), a 307 here would break the action's
  // response and the client shows "This page couldn't load". The action checks
  // the session itself, so only page loads are redirected.
  if (request.method !== "GET" && request.method !== "HEAD") {
    return NextResponse.next();
  }

  // Without options: we keep Better Auth's default cookie prefix, and the
  // helper also finds the __Secure- variant set over https.
  if (getSessionCookie(request)) {
    return NextResponse.next();
  }

  const { pathname, search } = request.nextUrl;
  return NextResponse.redirect(
    new URL(authPageHref("/sign-in", pathname + search), request.url),
  );
}

// Next.js: the matcher is read at build time, so it must be literals. /:path*
// matches the page itself and everything under it. /sign-in and /sign-up are
// left out on purpose: redirecting signed-in users away from them by cookie
// alone would loop with a fake cookie (proxy → /shelf, requireUser → /sign-in).
export const config = {
  matcher: ["/shelf/:path*", "/scan/:path*", "/routine/:path*"],
};
