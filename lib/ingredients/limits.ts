// Limits on a typed ingredient list, shared by the Server Actions' validation
// and the error texts on the scan page. A file of plain constants, without
// Zod, so a Client Component can import it without pulling Zod into the bundle.
//
// A typical label lists 20–60 names of up to ~60 characters; the limits leave
// room for long lists and long names. Input over a limit is rejected, never
// cut: a shortened list could silently drop an active. That is also why the
// fields have no maxLength: the browser would cut pasted text without a word.

/** Characters in the pasted text. */
export const MAX_LIST_LENGTH = 10_000;

/** Names in one list, after parsing. */
export const MAX_NAMES = 150;

/** Characters in one name. */
export const MAX_NAME_LENGTH = 300;
