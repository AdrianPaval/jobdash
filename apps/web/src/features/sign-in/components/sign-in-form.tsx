"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/ui/button";
import { Field } from "@/ui/field";
import { authClient, errorKey } from "./auth-client";
import { AuthForm, field } from "./auth-form";
import { CodeField, PasswordField } from "./fields";

type Step = "password" | "code" | "backup-code";

export function SignInForm() {
  const t = useTranslations("signIn");
  const [step, setStep] = useState<Step>("password");
  const enter = () => {
    window.location.assign("/jobs");
  };

  if (step === "password") {
    return (
      <AuthForm
        key={step}
        submitLabel={t("signIn")}
        failedMessage={t("failed")}
        onSubmit={async (fields) => {
          const { data, error } = await authClient.signIn.email({
            email: field(fields, "email"),
            password: field(fields, "password"),
          });
          if (error) return t(errorKey(error, "wrongPassword"));
          if ("twoFactorRedirect" in data) setStep("code");
          else enter();
        }}
      >
        <Field label={t("email")} name="email" type="email" autoComplete="username" required />
        <PasswordField />
      </AuthForm>
    );
  }

  const withApp = step === "code";
  return (
    <>
      <AuthForm
        key={step}
        submitLabel={t("continue")}
        failedMessage={t("failed")}
        onSubmit={async (fields) => {
          const code = field(fields, "code").trim();
          const { error } = withApp
            ? await authClient.twoFactor.verifyTotp({ code })
            : await authClient.twoFactor.verifyBackupCode({ code });
          if (error) return t(errorKey(error, "wrongCode"));
          enter();
        }}
      >
        {withApp ? (
          <>
            <p className="text-mute">{t("codeHelp")}</p>
            <CodeField autoFocus />
          </>
        ) : (
          <Field label={t("backupCode")} name="code" autoComplete="off" required autoFocus />
        )}
      </AuthForm>
      <Button
        size="small"
        className="mt-4"
        onClick={() => {
          setStep(withApp ? "backup-code" : "code");
        }}
      >
        {withApp ? t("useBackupCode") : t("useApp")}
      </Button>
    </>
  );
}
