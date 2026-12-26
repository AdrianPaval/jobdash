"use client";

import { useState } from "react";
import type { Messages } from "../messages";
import { authClient, explain } from "./auth-client";
import { AuthForm, field } from "./auth-form";
import { CodeField } from "./code-field";

type Step = "password" | "code" | "backup-code";

export function SignInForm({ messages }: { messages: Messages }) {
  const [step, setStep] = useState<Step>("password");
  const enter = () => {
    window.location.assign("/jobs");
  };

  if (step === "password") {
    return (
      <AuthForm
        key={step}
        submitLabel={messages.signIn}
        failedMessage={messages.failed}
        onSubmit={async (fields) => {
          const { data, error } = await authClient.signIn.email({
            email: field(fields, "email"),
            password: field(fields, "password"),
          });
          if (error) return explain(error, messages, messages.wrongPassword);
          if ("twoFactorRedirect" in data) setStep("code");
          else enter();
        }}
      >
        <p>
          <label>
            {messages.email} <input name="email" type="email" autoComplete="username" required />
          </label>
        </p>
        <p>
          <label>
            {messages.password}{" "}
            <input name="password" type="password" autoComplete="current-password" required />
          </label>
        </p>
      </AuthForm>
    );
  }

  const withApp = step === "code";
  return (
    <>
      <AuthForm
        key={step}
        submitLabel={messages.continue}
        failedMessage={messages.failed}
        onSubmit={async (fields) => {
          const code = field(fields, "code").trim();
          const { error } = withApp
            ? await authClient.twoFactor.verifyTotp({ code })
            : await authClient.twoFactor.verifyBackupCode({ code });
          if (error) return explain(error, messages, messages.wrongCode);
          enter();
        }}
      >
        {withApp ? (
          <>
            <p>{messages.codeHelp}</p>
            <CodeField messages={messages} />
          </>
        ) : (
          <p>
            <label>
              {messages.backupCode} <input name="code" autoComplete="off" required />
            </label>
          </p>
        )}
      </AuthForm>
      <p>
        <button
          type="button"
          onClick={() => {
            setStep(withApp ? "backup-code" : "code");
          }}
        >
          {withApp ? messages.useBackupCode : messages.useApp}
        </button>
      </p>
    </>
  );
}
