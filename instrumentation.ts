// Next.js: `register` runs once when a server instance starts, before it handles
// requests. Importing env here makes a bad config fail at startup, not on the
// first request that needs the database.
export async function register() {
  await import("@/lib/env");
}
