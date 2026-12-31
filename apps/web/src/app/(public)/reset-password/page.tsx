import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ResetPasswordForm } from "@/features/sign-in/components/reset-password-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("signIn"))("resetTitle") };
}

/** Where a reset link leads. Its token stays in the browser until the form sends it. */
export default async function ResetPasswordPage() {
  const t = await getTranslations("signIn");
  return (
    <>
      <h1 className="mb-4 font-display text-title font-bold">{t("resetTitle")}</h1>
      <ResetPasswordForm />
    </>
  );
}
