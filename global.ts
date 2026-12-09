// i18n: augments next-intl's types so t() only accepts keys that exist in
// en.json (a typo is a tsc error) and getLocale() returns Locale, not string.
// en.json is the source of truth; other locales must match its shape.
//
// A .ts file, not .d.ts: skipLibCheck skips every .d.ts, ours included, so a
// broken augmentation there fails silently and t() quietly accepts any string.

// TS only augments modules that are part of the program. The app imports
// "next-intl/server", never the root "next-intl" that re-exports AppConfig,
// so without this import the augmentation below has nothing to attach to.
import type {} from "next-intl";
import type { Locale } from "@/i18n/request";
import type { IngredientFunction } from "@/lib/ingredients/functions";
import type messages from "@/messages/en.json";

declare module "next-intl" {
  interface AppConfig {
    Locale: Locale;
    Messages: typeof messages;
  }
}

// en.json must label every ingredient function and nothing else. t(fn) alone
// catches only a missing label; this also catches a label for a removed value.
type Equal<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Assert<T extends true> = T;
export type FunctionLabelsMatchSchema = Assert<
  Equal<IngredientFunction, keyof (typeof messages)["IngredientFunctions"]>
>;
