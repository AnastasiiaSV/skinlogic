import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  fieldErrorsFrom,
  nameFromEmail,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  signInSchema,
  signUpSchema,
} from "@/lib/auth/credentials";

const validInput = { email: "user@example.com", password: "a".repeat(8) };

// A well-formed address of the given length (252 to 314): 64-character local
// part, domain labels within the 63-character DNS limit. Only length can fail it.
function emailOfLength(length: number): string {
  const labels = ["b", "c", "d"].map((letter) => letter.repeat(60));
  return `${"a".repeat(64)}@${labels.join(".")}.${"e".repeat(length - 252)}.com`;
}

// What the actions do: parse, then turn the failure into field errors.
function errorsFor(
  input: Record<string, unknown>,
  schema: z.ZodType = signUpSchema,
) {
  const result = schema.safeParse(input);
  return result.success ? {} : fieldErrorsFrom(result.error);
}

describe("signUpSchema", () => {
  it("accepts a valid email and password", () => {
    expect(signUpSchema.parse(validInput)).toEqual(validInput);
  });

  describe("email", () => {
    it("trims spaces around the email before checking it", () => {
      const result = signUpSchema.parse({
        ...validInput,
        email: "  user@example.com \n",
      });

      expect(result.email).toBe("user@example.com");
    });

    it.each([
      ["a missing field", null],
      ["a File", new File(["x"], "email.txt")],
      ["an empty string", ""],
      ["only spaces", "   "],
      ["text without @", "user.example.com"],
      ["a well-formed address of 255 characters", emailOfLength(255)],
    ])("rejects %s as emailInvalid", (_case, email) => {
      expect(errorsFor({ ...validInput, email })).toEqual({
        email: "emailInvalid",
      });
    });

    it("accepts an address of exactly 254 characters", () => {
      const email = emailOfLength(254);
      expect(email).toHaveLength(254);

      expect(errorsFor({ ...validInput, email })).toEqual({});
    });
  });

  describe("password", () => {
    it.each([
      ["a missing field", null],
      ["a File", new File(["x"], "password.txt")],
      ["an empty string", ""],
    ])("rejects %s as passwordRequired", (_case, password) => {
      expect(errorsFor({ ...validInput, password })).toEqual({
        password: "passwordRequired",
      });
    });

    it.each([
      [PASSWORD_MIN_LENGTH - 1, { password: "passwordTooShort" }],
      [PASSWORD_MIN_LENGTH, {}],
      [PASSWORD_MAX_LENGTH, {}],
      [PASSWORD_MAX_LENGTH + 1, { password: "passwordTooLong" }],
    ])("with %i characters gives %o", (length, expected) => {
      expect(
        errorsFor({ ...validInput, password: "a".repeat(length) }),
      ).toEqual(expected);
    });

    it("keeps spaces in the password and counts them", () => {
      const password = " pass word ";

      expect(signUpSchema.parse({ ...validInput, password }).password).toBe(
        password,
      );
      // 7 characters once trimmed, so trimming would have rejected it.
      expect(errorsFor({ ...validInput, password: "  1234567  " })).toEqual({});
    });
  });

  it("reports both fields when both are missing", () => {
    expect(errorsFor({})).toEqual({
      email: "emailInvalid",
      password: "passwordRequired",
    });
  });
});

describe("signInSchema", () => {
  const signInErrorsFor = (input: Record<string, unknown>) =>
    errorsFor(input, signInSchema);

  it("uses the sign-up email rule", () => {
    expect(
      signInSchema.parse({ ...validInput, email: " user@example.com " }).email,
    ).toBe("user@example.com");
    expect(signInErrorsFor({ ...validInput, email: "user" })).toEqual({
      email: "emailInvalid",
    });
    expect(
      signInErrorsFor({ ...validInput, email: emailOfLength(255) }),
    ).toEqual({ email: "emailInvalid" });
  });

  it.each([
    ["a missing field", null],
    ["a File", new File(["x"], "password.txt")],
    ["an empty string", ""],
  ])("rejects %s as passwordRequired", (_case, password) => {
    expect(signInErrorsFor({ ...validInput, password })).toEqual({
      password: "passwordRequired",
    });
  });

  it.each([1, PASSWORD_MIN_LENGTH - 1, PASSWORD_MAX_LENGTH + 1, 200])(
    "accepts a password of %i characters: length is a sign-up rule",
    (length) => {
      expect(
        signInErrorsFor({ ...validInput, password: "a".repeat(length) }),
      ).toEqual({});
    },
  );

  it("keeps spaces at the ends of the password", () => {
    const password = "  secret  ";

    expect(signInSchema.parse({ ...validInput, password }).password).toBe(
      password,
    );
  });
});

describe("fieldErrorsFrom", () => {
  it("keeps only the first error of a field", () => {
    const schema = z.object({
      password: z
        .string()
        .min(3, { error: "passwordTooShort" })
        .regex(/\d/, { error: "passwordRequired" }),
    });
    const result = schema.safeParse({ password: "a" });
    expect(result.success).toBe(false);
    if (result.success) return;

    expect(fieldErrorsFrom(result.error)).toEqual({
      password: "passwordTooShort",
    });
  });

  it("turns a message that is not an error code into unexpected", () => {
    const schema = z.object({ email: z.string({ error: "Required" }) });
    const result = schema.safeParse({});
    expect(result.success).toBe(false);
    if (result.success) return;

    expect(fieldErrorsFrom(result.error)).toEqual({ email: "unexpected" });
  });

  it("ignores fields other than email and password", () => {
    const schema = z.object({ name: z.string({ error: "emailInvalid" }) });
    const result = schema.safeParse({});
    expect(result.success).toBe(false);
    if (result.success) return;

    expect(fieldErrorsFrom(result.error)).toEqual({});
  });
});

describe("nameFromEmail", () => {
  it("returns the part before @", () => {
    expect(nameFromEmail("a.b+c@x.com")).toBe("a.b+c");
  });
});
