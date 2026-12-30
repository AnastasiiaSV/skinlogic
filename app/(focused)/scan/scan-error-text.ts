import { useTranslations } from "next-intl";

import {
  MAX_LIST_LENGTH,
  MAX_NAME_LENGTH,
  MAX_NAMES,
} from "@/lib/ingredients/limits";

import type { MatchListResult } from "./actions";

export type ScanErrorCode = Extract<MatchListResult, { ok: false }>["error"];

/** Codes the user fixes in the text field; the field is marked invalid. */
export function isInputError(code: ScanErrorCode): boolean {
  return code !== "sessionExpired" && code !== "unexpected";
}

/** The text for every code matchList can return. */
export function useScanErrorText(): (code: ScanErrorCode) => string {
  const t = useTranslations("ScanPage.errors");

  // A switch rather than t(code): each message has its own ICU arguments,
  // and only literal keys let t() type-check them.
  return (code) => {
    switch (code) {
      case "listEmpty":
        return t("listEmpty");
      case "listTooLong":
        return t("listTooLong", { max: MAX_LIST_LENGTH });
      case "tooManyNames":
        return t("tooManyNames", { max: MAX_NAMES });
      case "nameTooLong":
        return t("nameTooLong", { max: MAX_NAME_LENGTH });
      case "sessionExpired":
        return t("sessionExpired");
      case "unexpected":
        return t("unexpected");
    }
  };
}
