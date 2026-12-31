"use client";

import { unstable_rethrow } from "next/navigation";
import { type FormEvent, useActionState, useRef, useState } from "react";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

import type { DeleteProductState } from "./actions";

export interface DeleteProductLabels {
  trigger: string;
  title: string;
  description: string;
  cancel: string;
  confirm: string;
  pending: string;
  failed: string;
}

interface DeleteProductButtonProps {
  /** deleteProduct with the product id bound by the page. */
  action: () => Promise<DeleteProductState>;
  // i18n: translated on the server, like SignOutButton's labels, so this
  // island needs no NextIntlClientProvider.
  labels: DeleteProductLabels;
}

const initialState: DeleteProductState = { status: "idle" };

/** "Delete product" and its confirmation dialog. */
export function DeleteProductButton({
  action,
  labels,
}: DeleteProductButtonProps) {
  const [open, setOpen] = useState(false);
  // Whether a delete request is in flight. A ref, not state: onSubmit and
  // onOpenChange must see it at once, before React re-renders, and
  // useActionState's isPending lives in the popup, out of this component's
  // reach.
  const pendingRef = useRef(false);

  async function runAction(): Promise<DeleteProductState> {
    try {
      return await action();
    } catch (error) {
      // Next.js: on success the action calls redirect(), which reaches the
      // client as a rejected promise; the router's redirect boundary must get
      // it, so it is thrown on. Anything else is a network failure (the
      // request never got an answer). Retrying is safe: deleting a deleted
      // product changes nothing.
      unstable_rethrow(error);
      return { status: "failed" };
    } finally {
      pendingRef.current = false;
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    // A second click before React re-renders the button as disabled: React
    // skips the form action when onSubmit prevents the default.
    if (pendingRef.current) {
      event.preventDefault();
      return;
    }
    pendingRef.current = true;
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        // Escape and Cancel can't close the dialog mid-request: the result,
        // an error or the redirect, must have somewhere to land.
        if (!nextOpen && pendingRef.current) {
          return;
        }
        setOpen(nextOpen);
      }}
    >
      <AlertDialogTrigger
        render={<Button variant="destructive" className="self-start" />}
      >
        {labels.trigger}
      </AlertDialogTrigger>
      <AlertDialogContent>
        {/* Base UI unmounts the popup when it closes, so this state starts
            fresh, without the last error, every time the dialog opens. */}
        <DeleteConfirmation
          runAction={runAction}
          onSubmit={handleSubmit}
          labels={labels}
        />
      </AlertDialogContent>
    </AlertDialog>
  );
}

function DeleteConfirmation({
  runAction,
  onSubmit,
  labels,
}: {
  runAction: () => Promise<DeleteProductState>;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  labels: DeleteProductLabels;
}) {
  const [state, formAction, isPending] = useActionState(
    runAction,
    initialState,
  );

  return (
    <form action={formAction} onSubmit={onSubmit} className="grid gap-4">
      <AlertDialogHeader>
        {/* wrap-anywhere: the header is a grid that centers its items, so
            the title is sized from min-content, and a long product name
            without spaces would otherwise run out of the dialog. */}
        <AlertDialogTitle className="wrap-anywhere">
          {labels.title}
        </AlertDialogTitle>
        <AlertDialogDescription>{labels.description}</AlertDialogDescription>
      </AlertDialogHeader>
      {state.status === "failed" && !isPending && (
        <p
          role="alert"
          className="text-center text-body text-destructive sm:text-left"
        >
          {labels.failed}
        </p>
      )}
      <AlertDialogFooter>
        <AlertDialogCancel disabled={isPending}>
          {labels.cancel}
        </AlertDialogCancel>
        {/* focusableWhenDisabled: aria-disabled instead of disabled, so
            focus stays on the button while the request runs instead of
            falling to the document body. pointer-events-auto undoes the
            Button default for aria-disabled: with pointer-events-none a
            second click went through the button to the popup, and focus
            moved there. Base UI still ignores clicks while it is disabled. */}
        <Button
          type="submit"
          variant="destructive"
          disabled={isPending}
          focusableWhenDisabled
          className="aria-disabled:pointer-events-auto"
        >
          {isPending ? labels.pending : labels.confirm}
        </Button>
      </AlertDialogFooter>
    </form>
  );
}
