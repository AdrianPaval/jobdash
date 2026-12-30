import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { GitHubButton } from "@/features/sign-in/components/github-button";
import { SetUpTwoFactor } from "@/features/sign-in/components/set-up-two-factor";
import { SignInForm } from "@/features/sign-in/components/sign-in-form";
import { SignOutButton } from "@/features/sign-in/components/sign-out-button";
import { getCurrentSignInState, getGitHub } from "@/server/auth/get-auth";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("signIn"))("signIn") };
}

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const [{ status }, t, { error, deleted }] = await Promise.all([
    getCurrentSignInState(),
    getTranslations("signIn"),
    searchParams,
  ]);
  if (status === "signed-in") redirect("/jobs");

  const mustSetUp = status === "must-set-up-2fa";
  return (
    <>
      <h1 className="mb-4 font-display text-title font-bold">
        {mustSetUp ? t("setUpTitle") : t("signIn")}
      </h1>
      {mustSetUp ? (
        <SetUpTwoFactor />
      ) : (
        <>
          {deleted !== undefined && (
            <p role="status" className="mb-4 font-semibold">
              {t("deleted")}
            </p>
          )}
          <SignInForm />
          {getGitHub() && <GitHubButton from="/sign-in" error={error} />}
        </>
      )}
      {mustSetUp && (
        <div className="mt-6 border-t border-line-soft pt-4">
          <SignOutButton place="page" />
        </div>
      )}
    </>
  );
}
