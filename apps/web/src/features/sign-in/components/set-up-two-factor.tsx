"use client";

import { useState } from "react";
import type { Messages } from "../messages";
import { authClient, explain } from "./auth-client";
import { AuthForm, field } from "./auth-form";
import { CodeField } from "./code-field";

type Enrolment = { totpURI: string; backupCodes: string[] };

export function SetUpTwoFactor({ messages }: { messages: Messages }) {
  const [enrolment, setEnrolment] = useState<Enrolment>();

  if (!enrolment) {
    return (
      <AuthForm
        key="password"
        submitLabel={messages.continue}
        failedMessage={messages.failed}
        onSubmit={async (fields) => {
          const { data, error } = await authClient.twoFactor.enable({
            password: field(fields, "password"),
          });
          if (error) return explain(error, messages, messages.wrongPassword);
          if (!("totpURI" in data)) return messages.failed;
          setEnrolment(data);
        }}
      >
        <p>{messages.setUpIntro}</p>
        <p>
          <label>
            {messages.password}{" "}
            <input name="password" type="password" autoComplete="current-password" required />
          </label>
        </p>
      </AuthForm>
    );
  }

  const key = new URL(enrolment.totpURI).searchParams.get("secret") ?? "";
  return (
    <AuthForm
      key="code"
      submitLabel={messages.finish}
      failedMessage={messages.failed}
      onSubmit={async (fields) => {
        const { error } = await authClient.twoFactor.verifyTotp({ code: field(fields, "code") });
        if (error) return explain(error, messages, messages.wrongCode);
        window.location.assign("/jobs");
      }}
    >
      <p>
        {messages.addKey} <code>{key.match(/.{1,4}/g)?.join(" ")}</code>
      </p>
      <p>
        <a href={enrolment.totpURI}>{messages.openApp}</a>
      </p>
      <p>{messages.saveCodes}</p>
      <ul>
        {enrolment.backupCodes.map((code) => (
          <li key={code}>
            <code>{code}</code>
          </li>
        ))}
      </ul>
      <p>
        <label>
          <input type="checkbox" required /> {messages.codesSaved}
        </label>
      </p>
      <CodeField messages={messages} />
    </AuthForm>
  );
}
