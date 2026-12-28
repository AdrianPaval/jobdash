"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Field } from "@/ui/field";
import { authClient, errorReason, type ErrorReason } from "./auth-client";
import { AuthForm, field } from "./auth-form";
import { useSecretFromLink } from "./use-secret-from-link";

/** Swaps the code for a ticket. The next page then opens in the invite's language. */
async function enter(code: string): Promise<ErrorReason | undefined> {
  const { error } = await authClient.$fetch("/invite/check", { method: "POST", body: { code } });
  if (error) return errorReason(error, "invalidInvite");
  window.location.assign("/sign-up");
  return undefined;
}

/**
 * An invite's code, from the link that opened the page or typed in. `hasLapsed` is for a visitor sent
 * back because the time to sign up ran out.
 */
export function InviteForm({ hasLapsed }: { hasLapsed: boolean }) {
  const t = useTranslations("signIn");
  const [link, setLink] = useState<"checking" | ErrorReason | undefined>(
    hasLapsed ? "invalidInvite" : undefined,
  );
  useSecretFromLink((code) => {
    setLink("checking");
    void enter(code)
      .catch(() => "failed" as const)
      .then((reason) => {
        if (reason) setLink(reason);
      });
  });

  return (
    <>
      <p role="status" className="mb-4 font-semibold empty:hidden">
        {link && t(link)}
      </p>
      <AuthForm
        submitLabel={t("continue")}
        errorText={t}
        onSubmit={(fields) => {
          setLink(undefined);
          return enter(field(fields, "code"));
        }}
      >
        <p className="text-mute">{t("inviteIntro")}</p>
        <Field
          label={t("inviteCode")}
          name="code"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={100}
          required
        />
      </AuthForm>
    </>
  );
}
