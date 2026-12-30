import { isAPIError } from "better-auth/api";

export interface SafeErrorFields {
  name: string;
  /** Better Auth's error code, e.g. "FAILED_TO_CREATE_USER". */
  code?: string;
  /** The Postgres SQLSTATE of the underlying query, e.g. "23505". */
  causeCode?: string;
}

/**
 * The parts of an error that are safe to log. Not the message: a failed
 * Drizzle query (DrizzleQueryError) puts its parameters there. For accounts
 * one of them is the password hash; elsewhere they can be text the user
 * typed, such as an ingredient list. Not the cause either: the pg error's
 * `detail` repeats the offending value, e.g. the email.
 */
export function safeErrorFields(error: unknown): SafeErrorFields {
  if (!(error instanceof Error)) {
    return { name: typeof error };
  }

  const fields: SafeErrorFields = { name: error.name };
  if (isAPIError(error) && typeof error.body?.code === "string") {
    fields.code = error.body.code;
  }
  const { cause } = error;
  if (
    typeof cause === "object" &&
    cause !== null &&
    "code" in cause &&
    typeof cause.code === "string"
  ) {
    fields.causeCode = cause.code;
  }
  return fields;
}

/**
 * Log arguments with nothing sensitive left in them. Better Auth passes raw
 * errors to its logger, e.g. a failed session DELETE whose DrizzleQueryError
 * message holds the session token, or a failed user insert with the password
 * hash. An Error is reduced to safeErrorFields; anything else is omitted,
 * because we can't know what a plain object or string carries.
 */
export function safeLogArgs(args: unknown[]): unknown[] {
  return args.map((arg) =>
    arg instanceof Error ? safeErrorFields(arg) : "[omitted]",
  );
}
