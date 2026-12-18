"use client";

import { type FormEvent, useActionState, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

import { signOut, type SignOutState } from "../../(auth)/actions";

interface SignOutButtonProps {
  // i18n: translated on the server, like CredentialsForm's labels.
  labels: { signOut: string; failed: string };
}

const initialState: SignOutState = { status: "idle" };

export function SignOutButton({ labels }: SignOutButtonProps) {
  // React: only for the form without JavaScript. formAction is what <form
  // action> accepts and still posts without JS, and the state brings a failure
  // back with the re-rendered page. With JS, handleSubmit takes over.
  const [noJsState, formAction] = useActionState(signOut, initialState);
  const [isPending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  // Next.js: the action clears the cookie, so Next re-renders this page in the
  // same response, and requireUser() there redirects to /sign-in. Reloading
  // from an effect after the state update came too late: the redirect had
  // already unmounted this button. So the click calls the action itself and
  // reloads right after it resolves.
  //
  // A full page load, not redirect() in the action or router.push: the client
  // router keeps visited pages hidden with React <Activity> rather than
  // unmounting them, so after a soft redirect the user's email stayed in the
  // hidden DOM, and the router cache still held signed-in pages. A reload
  // drops the DOM, React state and the router cache together. replace(), not
  // assign(): the signed-in page doesn't stay behind in the history.
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFailed(false);
    startTransition(async () => {
      const result = await signOut();
      if (result.status === "signedOut") {
        window.location.replace("/");
      } else {
        setFailed(true);
      }
    });
  }

  return (
    // Without JavaScript onSubmit never runs and the browser posts the form to
    // the action: the page renders again and requireUser() sends the user to
    // /sign-in. preventDefault() above keeps React from also posting it.
    <form
      action={formAction}
      onSubmit={handleSubmit}
      className="flex flex-col gap-2"
    >
      <Button
        type="submit"
        variant="outline"
        size="default"
        disabled={isPending}
        className="self-start"
      >
        {labels.signOut}
      </Button>
      {(failed || noJsState.status === "failed") && (
        <p role="alert" className="text-caption text-destructive">
          {labels.failed}
        </p>
      )}
    </form>
  );
}
