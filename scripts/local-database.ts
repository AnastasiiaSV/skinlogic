// WHATWG URL keeps IPv6 hosts in brackets.
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Throws unless the URL points at a database on this machine. For scripts that
 * write to the database to measure it and must never reach a shared one.
 */
export function assertLocalDatabaseUrl(databaseUrl: string): void {
  const url = new URL(databaseUrl);

  // pg takes the host from ?host= over the one before the path, so
  // postgresql://localhost/db?host=prod.example.com connects to prod.
  if (url.searchParams.has("host") || url.searchParams.has("hostaddr")) {
    throw new Error(
      "Refusing to run: DATABASE_URL sets the host in its query string.",
    );
  }

  // postgres:// is not a special scheme, so the URL parser keeps the host's case.
  const host = url.hostname.toLowerCase();
  if (!LOCAL_HOSTS.has(host)) {
    // Only the host: the URL itself contains the password.
    throw new Error(
      `Refusing to run against "${host || "(no host)"}": only a local database (localhost, 127.0.0.1, ::1) is allowed.`,
    );
  }
}
