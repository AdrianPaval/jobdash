"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { ButtonLink } from "@/ui/button";
import { authClient, errorReason, reasonOfCode } from "./auth-client";
import { AuthForm, field } from "./auth-form";
import { NewPasswordField } from "./fields";
import { useSecretFromLink } from "./use-secret-from-link";

/** Sets a new password with the owner's reset link. */
export function ResetPasswordForm() {
  const t = useTranslations("signIn");
  const [token, setToken] = useState("");
  const [isDone, setIsDone] = useState(false);
  useSecretFromLink(setToken);

  if (isDone)
    return (
      <>
        <p role="status" className="mb-4 font-semibold">
          {t("resetDone")}
        </p>
        <ButtonLink href="/sign-in">{t("signIn")}</ButtonLink>
      </>
    );
  return (
    <AuthForm
      submitLabel={t("savePassword")}
      errorText={t}
      onSubmit={async (fields) => {
        if (!token) return "badLink";
        const { error } = await authClient.resetPassword({
          token,
          newPassword: field(fields, "password"),
        });
        if (error) return reasonOfCode(error.code) ?? errorReason(error, "badLink");
        setIsDone(true);
      }}
    >
      <p className="text-mute">{t("resetIntro")}</p>
      <NewPasswordField label={t("newPassword")} />
    </AuthForm>
  );
}
