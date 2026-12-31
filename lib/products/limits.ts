// Limits on a product saved from the scan page, shared by the Server Action's
// validation and the error texts on the page. Plain constants, without Zod,
// so a Client Component can import them without pulling Zod into the bundle.
//
// Longer input is rejected, never cut, for the same reason as the ingredient
// limits in lib/ingredients/limits.ts: the user should see what is saved.

/** Characters in a product name, after whitespace is tidied up. */
export const MAX_PRODUCT_NAME_LENGTH = 200;

/** Characters in a brand, after whitespace is tidied up. */
export const MAX_BRAND_LENGTH = 100;
