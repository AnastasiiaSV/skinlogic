"use client";

import { useActionState, useEffect } from "react";

import { Button } from "@/components/ui/button";

import { signOut, type SignOutState } from "../../(auth)/actions";

interface SignOutButtonProps {
  // i18n: translated on the server, like CredentialsForm's labels.
  labels: { signOut: string; failed: string };
}

const initialState: SignOutState = { status: "idle" };

export function SignOutButton({ labels }: SignOutButtonProps) {
  // React: useActionState gives the action's result back to the component.
  // A plain <form action={signOut}> would discard it, and we need it to know
  // when to reload and when to show the error.
  const [state, formAction, isPending] = useActionState(signOut, initialState);

  // Next.js: a full page load, not redirect() in the action or router.push.
  // The client router keeps visited pages hidden with React <Activity> rather
  // than unmounting them, so after a soft redirect the user's email stayed in
  // the hidden DOM, and the router cache still held signed-in pages. A reload
  // drops the DOM, React state and the router cache together. replace(), not
  // assign(): the signed-in page doesn't stay behind in the history.
  useEffect(() => {
    if (state.status === "signedOut") {
      window.location.replace("/");
    }
  }, [state]);

  return (
    <form action={formAction} className="flex flex-col gap-2">
      <Button
        type="submit"
        variant="outline"
        size="default"
        disabled={isPending}
        className="self-start"
      >
        {labels.signOut}
      </Button>
      {state.status === "failed" && (
        <p role="alert" className="text-caption text-destructive">
          {labels.failed}
        </p>
      )}
    </form>
  );
}
