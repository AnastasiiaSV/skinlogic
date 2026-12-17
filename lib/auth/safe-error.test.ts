import { APIError } from "better-auth/api";
import { DrizzleQueryError } from "drizzle-orm";
import { DatabaseError } from "pg";
import { describe, expect, it } from "vitest";

import { safeErrorFields } from "@/lib/auth/safe-error";

const email = "person@example.com";
const passwordHash = "3f1c9a:9b8e7d6c5b4a39281706f5e4d3c2b1a0";

// What a failed insert into accounts looks like: Drizzle's error carries the
// query parameters in its message, pg's error repeats the value in `detail`.
function failedAccountInsert() {
  const pgError = new DatabaseError(
    'duplicate key value violates unique constraint "users_email_unique"',
    0,
    "error",
  );
  pgError.code = "23505";
  pgError.detail = `Key (email)=(${email}) already exists.`;

  return new DrizzleQueryError(
    'insert into "accounts" ("account_id", "user_id", "password") values ($1, $2, $3)',
    ["4b1c-user-id", "4b1c-user-id", passwordHash, email],
    pgError,
  );
}

describe("safeErrorFields", () => {
  it("keeps the name and the Postgres code of a failed query", () => {
    expect(safeErrorFields(failedAccountInsert())).toEqual({
      name: "Error",
      causeCode: "23505",
    });
  });

  it("leaves out the password hash and the email", () => {
    const error = failedAccountInsert();
    // The premise: both are in the raw error.
    expect(error.message).toContain(passwordHash);
    expect(error.cause).toHaveProperty(
      "detail",
      expect.stringContaining(email),
    );

    const logged = JSON.stringify(safeErrorFields(error));

    expect(logged).not.toContain(passwordHash);
    expect(logged).not.toContain(email);
  });

  it("keeps Better Auth's error code", () => {
    const error = APIError.from("UNPROCESSABLE_ENTITY", {
      code: "FAILED_TO_CREATE_USER",
      message: "Failed to create user",
    });

    expect(safeErrorFields(error)).toEqual({
      name: "APIError",
      code: "FAILED_TO_CREATE_USER",
    });
  });

  it("logs only the type of a thrown non-error", () => {
    expect(safeErrorFields(`bad ${email}`)).toEqual({ name: "string" });
  });
});
