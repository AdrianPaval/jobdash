"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { Button } from "@/ui/button";

const never = () => () => undefined;
/** False in the server's HTML, true once the page's script runs. */
const useScriptRuns = () =>
  useSyncExternalStore(
    never,
    () => true,
    () => false,
  );

type Props = {
  submitLabel: string;
  /** Returns the message to show, or nothing when it worked. */
  onSubmit: (fields: FormData) => Promise<string | undefined>;
  failedMessage: string;
  children: ReactNode;
};

/** A form that shows one error and can't be sent twice at once. */
export function AuthForm({ submitLabel, onSubmit, failedMessage, children }: Props) {
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const ready = useScriptRuns();

  async function submit(fields: FormData) {
    setPending(true);
    setError(undefined);
    setError(await onSubmit(fields).catch(() => failedMessage));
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
          {error}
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
