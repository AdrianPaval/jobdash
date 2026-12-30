import { useTranslations } from "next-intl";
import { Field } from "@/ui/field";

export function CodeField({ autoFocus = false }: { autoFocus?: boolean }) {
  const t = useTranslations("signIn");
  return (
    <Field
      label={t("code")}
      name="code"
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="[0-9]{6}"
      maxLength={6}
      required
      autoFocus={autoFocus}
    />
  );
}

/** A password being chosen, on sign-up and after a reset link. Better Auth asks for the same length. */
export function NewPasswordField({ label }: { label: string }) {
  const t = useTranslations("signIn");
  return (
    <Field
      label={label}
      help={t("passwordHelp")}
      name="password"
      type="password"
      autoComplete="new-password"
      minLength={8}
      maxLength={128}
      required
    />
  );
}

/** The password of today. Beside a new one, it needs another name and label. */
export function PasswordField({ label, name = "password" }: { label?: string; name?: string }) {
  const t = useTranslations("signIn");
  return (
    <Field
      label={label ?? t("password")}
      name={name}
      type="password"
      autoComplete="current-password"
      required
    />
  );
}
