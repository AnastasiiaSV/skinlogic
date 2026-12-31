import { useTranslations } from "next-intl";
import { type FormEvent, type Ref, useId } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import {
  isProductNameError,
  type SaveErrorCode,
  useSaveErrorText,
} from "./scan-error-text";

interface ProductFieldsProps {
  /** The form's id: the Save button outside it submits it with form={id}. */
  formId: string;
  name: string;
  brand: string;
  error: SaveErrorCode | null;
  saving: boolean;
  onNameChange: (name: string) => void;
  onBrandChange: (brand: string) => void;
  onSubmit: () => void;
  nameRef: Ref<HTMLInputElement>;
  brandRef: Ref<HTMLInputElement>;
}

/**
 * The product's name and brand. The form wraps only these two fields: the
 * row editor below is a form of its own, and forms can't be nested. Enter in
 * either field saves, like the Save button.
 */
export function ProductFields({
  formId,
  name,
  brand,
  error,
  saving,
  onNameChange,
  onBrandChange,
  onSubmit,
  nameRef,
  brandRef,
}: ProductFieldsProps) {
  const t = useTranslations("ScanPage.product");
  const errorText = useSaveErrorText();

  const id = useId();
  const nameId = `${id}-name`;
  const nameErrorId = `${id}-name-error`;
  const brandId = `${id}-brand`;
  const brandErrorId = `${id}-brand-error`;

  const nameError = isProductNameError(error) ? error : null;
  const brandError = error === "brandTooLong" ? error : null;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    // React: onSubmit rather than <form action>. The action prop would give
    // a transition and useFormStatus, but only to elements inside the form,
    // and the Save button is outside it. The flow runs its own transition.
    event.preventDefault();
    onSubmit();
  }

  return (
    // noValidate: errors come from the server as codes, in our own words.
    <form
      id={formId}
      onSubmit={handleSubmit}
      noValidate
      className="flex flex-col gap-4"
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor={nameId}>{t("name")}</Label>
        {/* No maxLength, as for the list: the browser would cut a pasted
            name without a word. The server checks the length. */}
        <Input
          ref={nameRef}
          id={nameId}
          value={name}
          onChange={(event) => onNameChange(event.target.value)}
          readOnly={saving}
          autoComplete="off"
          enterKeyHint="done"
          aria-invalid={nameError ? true : undefined}
          aria-describedby={nameError ? nameErrorId : undefined}
        />
        {nameError && (
          <p id={nameErrorId} className="text-caption text-destructive">
            {errorText(nameError)}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor={brandId}>
          {t("brand")}{" "}
          <span className="font-normal text-muted-foreground">
            {t("optional")}
          </span>
        </Label>
        <Input
          ref={brandRef}
          id={brandId}
          value={brand}
          onChange={(event) => onBrandChange(event.target.value)}
          readOnly={saving}
          autoComplete="off"
          enterKeyHint="done"
          aria-invalid={brandError ? true : undefined}
          aria-describedby={brandError ? brandErrorId : undefined}
        />
        {brandError && (
          <p id={brandErrorId} className="text-caption text-destructive">
            {errorText(brandError)}
          </p>
        )}
      </div>
    </form>
  );
}
