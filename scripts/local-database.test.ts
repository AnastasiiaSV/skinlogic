import { describe, expect, it } from "vitest";

import { assertLocalDatabaseUrl } from "./local-database";

describe("assertLocalDatabaseUrl", () => {
  it.each([
    "postgresql://user:pass@localhost:5432/db",
    "postgres://user:pass@127.0.0.1:5432/db",
    "postgresql://user:pass@[::1]:5432/db",
    "postgresql://user:pass@LOCALHOST/db",
  ])("accepts %s", (url) => {
    expect(() => assertLocalDatabaseUrl(url)).not.toThrow();
  });

  it("rejects a remote host", () => {
    expect(() =>
      assertLocalDatabaseUrl("postgresql://user:pass@ep-x.neon.tech/db"),
    ).toThrow(/ep-x\.neon\.tech/);
  });

  it("rejects a URL without a host", () => {
    expect(() => assertLocalDatabaseUrl("postgresql:///db")).toThrow(/no host/);
  });

  it.each(["host", "hostaddr"])(
    "rejects a local URL that overrides the host with ?%s=",
    (param) => {
      expect(() =>
        assertLocalDatabaseUrl(
          `postgresql://user:pass@localhost/db?${param}=ep-x.neon.tech`,
        ),
      ).toThrow(/query string/);
    },
  );

  it("does not put the password in the error", () => {
    expect(() =>
      assertLocalDatabaseUrl("postgresql://user:s3cret@ep-x.neon.tech/db"),
    ).not.toThrow(/s3cret/);
  });
});
