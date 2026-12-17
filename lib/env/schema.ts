import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.url({
    protocol: /^postgres(ql)?$/,
    error: "must be a postgres:// or postgresql:// URL",
  }),
  // Absolute URLs in metadata (og:image, canonical) are built from it. Not a
  // secret, so a default is safe: local builds work without setting it.
  SITE_URL: z
    .url({ protocol: /^https?$/, error: "must be an http:// or https:// URL" })
    .default("http://localhost:3000"),
  // Signs session cookies. No default: a secret committed to the repo would let
  // anyone forge a session. Generate one with `openssl rand -base64 32`.
  BETTER_AUTH_SECRET: z
    .string({ error: "is required" })
    .min(32, { error: "must be at least 32 characters" }),
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);

  if (!result.success) {
    // Only names and messages: the values are secrets and would end up in logs.
    const problems = result.error.issues.map(
      (issue) => `  ${issue.path.join(".")}: ${issue.message}`,
    );
    throw new Error(
      `Invalid environment variables (see .env.example):\n${problems.join("\n")}`,
    );
  }

  return result.data;
}
