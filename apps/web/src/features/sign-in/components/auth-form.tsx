"use client";

import { useState, type ReactNode } from "react";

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

  async function submit(fields: FormData) {
    setPending(true);
    setError(undefined);
    setError(await onSubmit(fields).catch(() => failedMessage));
    setPending(false);
  }

  return (
    // Without `post`, a click before the script loads would put the password in the address.
    <form
      method="post"
      onSubmit={(event) => {
        event.preventDefault();
        void submit(new FormData(event.currentTarget));
      }}
    >
      {children}
      {error && <p role="alert">{error}</p>}
      <p>
        <button type="submit" disabled={pending}>
          {submitLabel}
        </button>
      </p>
    </form>
  );
}

/** A form field's text. */
export function field(fields: FormData, name: string) {
  const value = fields.get(name);
  return typeof value === "string" ? value : "";
}
