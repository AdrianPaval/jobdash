"use client";

import { useTranslations } from "next-intl";
import { Field } from "@/ui/field";
import { authClient, errorReason, reasonOfCode } from "./auth-client";
import { AuthForm, field } from "./auth-form";
import { NewPasswordField } from "./fields";

/** The account an invite allows. Its name is the email, so there is nothing more to ask for. */
export function SignUpForm() {
  const t = useTranslations("signIn");
  return (
    <AuthForm
      submitLabel={t("createAccount")}
      errorText={t}
      onSubmit={async (fields) => {
        const { error } = await authClient.signUp.email({
          name: "",
          email: field(fields, "email"),
          password: field(fields, "password"),
        });
        if (error) return reasonOfCode(error.code) ?? errorReason(error, "failed");
        window.location.assign("/jobs");
      }}
    >
      <Field label={t("email")} name="email" type="email" autoComplete="username" required />
      <NewPasswordField label={t("password")} />
    </AuthForm>
  );
}
