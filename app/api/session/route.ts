import { getSession } from "@/lib/auth/session";

// Next.js: a route handler is an HTTP endpoint in the app folder: route.ts
// exports a function per method. This is a read from client code after the
// page has loaded, so a GET handler, not a Server Action: an action is a POST
// meant for mutations, and Next runs actions one at a time per client.
//
// The answer depends on the request's cookie, so it must never be cached.
// Reading cookies makes the handler dynamic for Next, and private, no-store
// keeps browsers and CDNs from storing it.
//
// Only a boolean: not the token, which Better Auth's own /get-session puts in
// its JSON, and not the email. The public header needs nothing else.
export async function GET() {
  const session = await getSession();

  return Response.json(
    { signedIn: session !== null },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
