"use client";

import type { Messages } from "../messages";
import { authClient } from "./auth-client";
import { AuthForm } from "./auth-form";

export function SignOutButton({ messages }: { messages: Messages }) {
  return (
    <AuthForm
      submitLabel={messages.signOut}
      failedMessage={messages.failed}
      onSubmit={async () => {
        const { error } = await authClient.signOut();
        if (error) return messages.failed;
        window.location.assign("/sign-in");
      }}
    >
      {null}
    </AuthForm>
  );
}
