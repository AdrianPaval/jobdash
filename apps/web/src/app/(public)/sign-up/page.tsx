import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { GitHubButton } from "@/features/sign-in/components/github-button";
import { SignUpForm } from "@/features/sign-in/components/sign-up-form";
import { getAuth, getCurrentSignInState, getGitHub } from "@/server/auth/get-auth";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("signIn"))("signUpTitle") };
}

/** For a visitor whose code was right. Whether they may join is checked again when they do. */
export default async function SignUpPage({ searchParams }: PageProps<"/sign-up">) {
  const [{ status }, t, { error }] = await Promise.all([
    getCurrentSignInState(),
    getTranslations("signIn"),
    searchParams,
  ]);
  if (status !== "signed-out") redirect("/jobs");
  const ticket = await getAuth().api.hasInviteTicket({ headers: await headers() });
  // Back from GitHub after the ticket ran out: the invite page says so.
  if (!ticket.isValid) redirect(error === undefined ? "/invite" : "/invite?error=INVITE_REQUIRED");

  return (
    <>
      <h1 className="mb-4 font-display text-title font-bold">{t("signUpTitle")}</h1>
      {error === undefined && <p className="mb-4 text-mute">{t("signUpIntro")}</p>}
      <SignUpForm />
      {getGitHub() && <GitHubButton from="/sign-up" error={error} />}
      <p className="mt-6 border-t border-line-soft pt-4">
        <a href="/invite" className="font-semibold underline underline-offset-2">
          {t("otherCode")}
        </a>
      </p>
    </>
  );
}
