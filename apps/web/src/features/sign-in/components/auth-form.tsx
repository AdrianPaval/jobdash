"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { Button } from "@/ui/button";
import type { ErrorReason } from "./auth-client";

const never = () => () => undefined;
/** False in the server's HTML, true once the page's script runs. */
export const useScriptRuns = () =>
  useSyncExternalStore(
    never,
    () => true,
    () => false,
  );

type Props<Reason extends string> = {
  submitLabel: string;
  /** Returns why it was refused, or nothing when it worked. A crash counts as "failed". */
  onSubmit: (fields: FormData) => Promise<Reason | undefined>;
  /** The text for a reason. Asked at every render, so it follows a change of language. */
  errorText: (reason: Reason | "failed") => string;
  children: ReactNode;
};

/** A form that shows one error and can't be sent twice at once. */
export function AuthForm<Reason extends string = ErrorReason>({
  submitLabel,
  onSubmit,
  errorText,
  children,
}: Props<Reason>) {
  const [error, setError] = useState<Reason | "failed">();
  const [pending, setPending] = useState(false);
  const ready = useScriptRuns();

  async function submit(fields: FormData) {
    setPending(true);
    setError(undefined);
    setError(await onSubmit(fields).catch(() => "failed" as const));
    setPending(false);
  }

  return (
    // The button waits for the script. If the browser still sends the form itself, `post` keeps the
    // password out of the address.
    <form
      method="post"
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void submit(new FormData(event.currentTarget));
      }}
    >
      {children}
      {error && (
        <p role="alert" className="font-semibold">
          {errorText(error)}
        </p>
      )}
      <Button type="submit" variant="ink" disabled={pending || !ready} className="self-start">
        {submitLabel}
      </Button>
    </form>
  );
}

/** A form field's text. */
export function field(fields: FormData, name: string) {
  const value = fields.get(name);
  return typeof value === "string" ? value : "";
}
