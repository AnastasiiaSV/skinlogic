import { describe, expect, it } from "vitest";

import { parseEnv } from "@/lib/env/schema";

describe("parseEnv", () => {
  it.each(["postgres", "postgresql"])("accepts a %s:// URL", (protocol) => {
    const DATABASE_URL = `${protocol}://user:pass@localhost:5432/db`;

    expect(parseEnv({ DATABASE_URL }).DATABASE_URL).toBe(DATABASE_URL);
  });

  it("strips variables that are not in the schema", () => {
    const env = parseEnv({
      DATABASE_URL: "postgresql://localhost/db",
      PATH: "/usr/bin",
    });

    expect(env).not.toHaveProperty("PATH");
  });

  it("names the missing variable", () => {
    expect(() => parseEnv({})).toThrow(/DATABASE_URL/);
  });

  it("rejects another protocol without leaking the value", () => {
    const parse = () =>
      parseEnv({ DATABASE_URL: "mysql://user:s3cret@localhost/db" });

    expect(parse).toThrow(/must be a postgres/);
    expect(parse).not.toThrow(/s3cret/);
  });

  describe("SITE_URL", () => {
    const DATABASE_URL = "postgresql://localhost/db";

    it("defaults to localhost when it is not set", () => {
      expect(parseEnv({ DATABASE_URL }).SITE_URL).toBe("http://localhost:3000");
    });

    it("keeps a set https URL", () => {
      const SITE_URL = "https://skinlogic.example";

      expect(parseEnv({ DATABASE_URL, SITE_URL }).SITE_URL).toBe(SITE_URL);
    });

    it("rejects a value that is not a URL", () => {
      expect(() => parseEnv({ DATABASE_URL, SITE_URL: "skinlogic" })).toThrow(
        /SITE_URL/,
      );
    });

    it("rejects a protocol other than http or https", () => {
      expect(() =>
        parseEnv({ DATABASE_URL, SITE_URL: "ftp://skinlogic.example" }),
      ).toThrow(/must be an http/);
    });
  });
});
