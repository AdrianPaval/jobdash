"use client";

import { useTranslations } from "next-intl";
import { authClient } from "@/features/sign-in/components/auth-client";
import { AuthForm, field } from "@/features/sign-in/components/auth-form";
import type { ActionResult } from "@/server/define-action";
import { Field } from "@/ui/field";
import { deleteAccount } from "../actions";
import { Expandable } from "./expandable";

type Refusal = Extract<ActionResult<void>, { ok: false }>["message"];

/** Asks for the account's email, because a wrong click can't be undone. */
export function DeleteAccount() {
  const t = useTranslations();
  return (
    <Expandable label={t("accountSettings.delete")}>
      {() => (
        <AuthForm<Refusal>
          submitLabel={t("accountSettings.deleteConfirm")}
          errorText={(reason) => t(reason === "failed" ? "errors.unexpected" : reason)}
          onSubmit={async (fields) => {
            const result = await deleteAccount({ email: field(fields, "email") });
            if (!result.ok) return result.message;
            // The session is gone already. This only takes its cookie away.
            await authClient.signOut().catch(() => null);
            window.location.assign("/sign-in?deleted");
          }}
        >
          <Field
            label={t("accountSettings.typeEmail")}
            name="email"
            type="email"
            autoComplete="off"
            required
          />
        </AuthForm>
      )}
    </Expandable>
  );
}
