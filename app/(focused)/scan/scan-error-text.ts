import { useTranslations } from "next-intl";

import {
  MAX_LIST_LENGTH,
  MAX_NAME_LENGTH,
  MAX_NAMES,
} from "@/lib/ingredients/limits";
import {
  MAX_BRAND_LENGTH,
  MAX_PRODUCT_NAME_LENGTH,
} from "@/lib/products/limits";

import type {
  MatchListResult,
  MatchNameResult,
  SaveProductResult,
} from "./actions";

/** Errors of the request itself, not of the text: see RequestAlert. */
export type RequestErrorCode = "sessionExpired" | "unexpected";

export type ScanErrorCode = Extract<MatchListResult, { ok: false }>["error"];

/** matchName's codes plus the checks the client runs before calling it. */
export type EditorErrorCode =
  | Extract<MatchNameResult, { ok: false }>["error"]
  | "duplicate"
  | "tooManyNames";

/**
 * saveProduct's codes plus two of the client's own: "editorOpen", checked
 * before sending, and "unconfirmed", when the call itself failed and the
 * product may or may not have been saved.
 */
export type SaveErrorCode =
  | Extract<SaveProductResult, { ok: false }>["error"]
  | "editorOpen"
  | "unconfirmed";

/** The save errors shown under a product field, which is marked invalid. */
export type ProductNameErrorCode = "productNameEmpty" | "productNameTooLong";

export function isProductNameError(
  code: SaveErrorCode | null,
): code is ProductNameErrorCode {
  return code === "productNameEmpty" || code === "productNameTooLong";
}

/** False for the codes the user fixes in the field, which is marked invalid. */
export function isRequestError(code: string): code is RequestErrorCode {
  return code === "sessionExpired" || code === "unexpected";
}

// The hooks below use a switch rather than t(code): each message has its own
// ICU arguments, and only literal keys let t() type-check them.

/** The text for the list errors shown under the step 1 field. */
export function useListErrorText(): (
  code: Exclude<ScanErrorCode, RequestErrorCode>,
) => string {
  const t = useTranslations("ScanPage.errors");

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
    }
  };
}

/** The text for the name errors shown under the editor's field. */
export function useNameErrorText(): (
  code: Exclude<EditorErrorCode, RequestErrorCode>,
) => string {
  const t = useTranslations("ScanPage.nameErrors");

  return (code) => {
    switch (code) {
      case "nameEmpty":
        return t("nameEmpty");
      case "nameTooLong":
        return t("nameTooLong", { max: MAX_NAME_LENGTH });
      case "duplicate":
        return t("duplicate");
      case "tooManyNames":
        return t("tooManyNames", { max: MAX_NAMES });
    }
  };
}

/** The text for every save error: under a field or in the alert. */
export function useSaveErrorText(): (code: SaveErrorCode) => string {
  const t = useTranslations("ScanPage.saveErrors");
  const tRequest = useTranslations("ScanPage.errors");

  return (code) => {
    switch (code) {
      case "productNameEmpty":
        return t("productNameEmpty");
      case "productNameTooLong":
        return t("productNameTooLong", { max: MAX_PRODUCT_NAME_LENGTH });
      case "brandTooLong":
        return t("brandTooLong", { max: MAX_BRAND_LENGTH });
      case "listEmpty":
        return t("listEmpty");
      case "listInvalid":
        return t("listInvalid");
      case "editorOpen":
        return t("editorOpen");
      case "unconfirmed":
        return t("unconfirmed");
      case "sessionExpired":
        return tRequest("sessionExpired");
      case "unexpected":
        return tRequest("unexpected");
    }
  };
}
