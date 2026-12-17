// Shared by the Better Auth config and, later, the sign-up form's Zod schema,
// so the server and the form enforce the same limits. Length only, no
// composition rules: they push people towards predictable passwords.
export const PASSWORD_MIN_LENGTH = 8;
// Bounds the work of hashing a password sent by an attacker.
export const PASSWORD_MAX_LENGTH = 128;
