import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { SetUpTwoFactor } from "@/features/sign-in/components/set-up-two-factor";
import { SignInForm } from "@/features/sign-in/components/sign-in-form";
import { SignOutButton } from "@/features/sign-in/components/sign-out-button";
import { getCurrentSignInState } from "@/server/auth/get-auth";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("signIn"))("signIn") };
}

export default async function SignInPage() {
  const [{ status }, t] = await Promise.all([getCurrentSignInState(), getTranslations("signIn")]);
  if (status === "signed-in") redirect("/jobs");

  const mustSetUp = status === "must-set-up-2fa";
  return (
    <>
      <h1 className="mb-4 font-display text-title font-bold">
        {mustSetUp ? t("setUpTitle") : t("signIn")}
      </h1>
      {mustSetUp ? <SetUpTwoFactor /> : <SignInForm />}
      {mustSetUp && (
        <div className="mt-6 border-t border-line-soft pt-4">
          <SignOutButton place="page" />
        </div>
      )}
    </>
  );
}
