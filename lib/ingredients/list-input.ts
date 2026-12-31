import { z } from "zod";

import { MAX_LIST_LENGTH, MAX_NAME_LENGTH, MAX_NAMES } from "./limits";
import { normalizeIngredientName } from "./normalize";
import { parseIngredientList } from "./parse-list";

// Validation of what the user types on the scan page: a whole list, or one
// name edited or added in review. Pure, so the Server Actions only add the
// session check and the database lookup.

// i18n: errors are codes, and the page turns them into text with t().
const LIST_ERROR_CODES = [
  "listEmpty",
  "listTooLong",
  "tooManyNames",
  "nameTooLong",
] as const;
const NAME_ERROR_CODES = ["nameEmpty", "nameTooLong"] as const;

export type ListErrorCode = (typeof LIST_ERROR_CODES)[number];
export type NameErrorCode = (typeof NAME_ERROR_CODES)[number];

export type ListInputResult =
  { ok: true; labels: string[] } | { ok: false; error: ListErrorCode };

export type NameInputResult =
  { ok: true; label: string } | { ok: false; error: NameErrorCode };

// DB: Postgres does not accept U+0000 in a text parameter, so a name holding
// it makes the whole lookup query fail. Neither the parser nor normalization
// removes it, so it goes before any other check.
function removeNullCharacters(value: string): string {
  return value.replaceAll("\u0000", "");
}

/**
 * Text typed into one field (a name, a product name, a brand) with U+0000
 * removed, the edges trimmed and inner whitespace collapsed to single spaces.
 */
export function tidyText(value: string): string {
  return removeNullCharacters(value).trim().replace(/\s+/g, " ");
}

// Every Zod message is an error code, so the first issue is the answer. A
// value that isn't a string (null, a number, an object) counts as empty.
const listError = (code: ListErrorCode) => ({ error: code });
const nameError = (code: NameErrorCode) => ({ error: code });

const listSchema = z
  .string(listError("listEmpty"))
  .overwrite(removeNullCharacters)
  .trim()
  .min(1, listError("listEmpty"))
  .max(MAX_LIST_LENGTH, listError("listTooLong"));

// One name is not split: what the user typed in the row is the name. That is
// how the user fixes a split the parser got wrong: "1,2-Hexanediol" written
// with a fullwidth hyphen (U+FF0D), which the parser cuts into two names.
const nameSchema = z
  .string(nameError("nameEmpty"))
  .overwrite(tidyText)
  // "*" is not empty, but nothing is left of it to match.
  .refine(
    (value) => normalizeIngredientName(value) !== "",
    nameError("nameEmpty"),
  )
  .max(MAX_NAME_LENGTH, nameError("nameTooLong"));

/** A pasted list split into names, in label order and in the user's spelling. */
export function parseListInput(value: unknown): ListInputResult {
  const parsed = listSchema.safeParse(value);
  if (!parsed.success) {
    return { ok: false, error: firstCode(parsed.error, LIST_ERROR_CODES) };
  }

  // Checked in code rather than in the schema, so the order of the errors is
  // the order of these lines.
  const labels = parseIngredientList(parsed.data);
  if (labels.length === 0) {
    return { ok: false, error: "listEmpty" };
  }
  if (labels.length > MAX_NAMES) {
    return { ok: false, error: "tooManyNames" };
  }
  if (labels.some((label) => label.length > MAX_NAME_LENGTH)) {
    return { ok: false, error: "nameTooLong" };
  }

  return { ok: true, labels };
}

/** One name with its whitespace tidied up, in the user's spelling. */
export function parseNameInput(value: unknown): NameInputResult {
  const parsed = nameSchema.safeParse(value);
  if (!parsed.success) {
    return { ok: false, error: firstCode(parsed.error, NAME_ERROR_CODES) };
  }

  return { ok: true, label: parsed.data };
}

function firstCode<Code extends string>(
  error: z.ZodError,
  codes: readonly Code[],
): Code {
  const message = error.issues[0]?.message;
  const code = codes.find((candidate) => candidate === message);
  // Only a schema rule without a code gets here: a bug, not a user error.
  if (code === undefined) {
    throw new Error(`Validation issue without an error code: ${message}`);
  }
  return code;
}
