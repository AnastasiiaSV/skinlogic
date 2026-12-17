import { describe, expect, it } from "vitest";

import { parseEnv } from "@/lib/env/schema";

const validEnv = {
  DATABASE_URL: "postgresql://localhost/db",
  BETTER_AUTH_SECRET: "a".repeat(32),
};

describe("parseEnv", () => {
  it.each(["postgres", "postgresql"])("accepts a %s:// URL", (protocol) => {
    const DATABASE_URL = `${protocol}://user:pass@localhost:5432/db`;

    expect(parseEnv({ ...validEnv, DATABASE_URL }).DATABASE_URL).toBe(
      DATABASE_URL,
    );
  });

  it("strips variables that are not in the schema", () => {
    const env = parseEnv({ ...validEnv, PATH: "/usr/bin" });

    expect(env).not.toHaveProperty("PATH");
  });

  it("names the missing variable", () => {
    expect(() => parseEnv({})).toThrow(/DATABASE_URL/);
  });

  it("rejects another protocol without leaking the value", () => {
    const parse = () =>
      parseEnv({
        ...validEnv,
        DATABASE_URL: "mysql://user:s3cret@localhost/db",
      });

    expect(parse).toThrow(/must be a postgres/);
    expect(parse).not.toThrow(/s3cret/);
  });

  describe("SITE_URL", () => {
    it("defaults to localhost when it is not set", () => {
      expect(parseEnv(validEnv).SITE_URL).toBe("http://localhost:3000");
    });

    it("keeps a set https URL", () => {
      const SITE_URL = "https://skinlogic.example";

      expect(parseEnv({ ...validEnv, SITE_URL }).SITE_URL).toBe(SITE_URL);
    });

    it("rejects a value that is not a URL", () => {
      expect(() => parseEnv({ ...validEnv, SITE_URL: "skinlogic" })).toThrow(
        /SITE_URL/,
      );
    });

    it("rejects a protocol other than http or https", () => {
      expect(() =>
        parseEnv({ ...validEnv, SITE_URL: "ftp://skinlogic.example" }),
      ).toThrow(/must be an http/);
    });
  });

  describe("BETTER_AUTH_SECRET", () => {
    it("is required", () => {
      const { DATABASE_URL } = validEnv;

      expect(() => parseEnv({ DATABASE_URL })).toThrow(
        /BETTER_AUTH_SECRET: is required/,
      );
    });

    it("rejects a secret shorter than 32 characters without leaking it", () => {
      const parse = () =>
        parseEnv({ ...validEnv, BETTER_AUTH_SECRET: "short-s3cret-value" });

      expect(parse).toThrow(/BETTER_AUTH_SECRET: must be at least 32/);
      expect(parse).not.toThrow(/short-s3cret-value/);
    });
  });
});
