import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ForgetSecret } from "@/features/sign-in/components/forget-secret";
import { InviteForm } from "@/features/sign-in/components/invite-form";
import { getCurrentSignInState } from "@/server/auth/get-auth";
import { ButtonLink } from "@/ui/button";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("signIn"))("inviteTitle") };
}

/** Where an invite link leads. The code stays in the browser until the form sends it. */
export default async function InvitePage({ searchParams }: PageProps<"/invite">) {
  const [{ status }, t, { error }] = await Promise.all([
    getCurrentSignInState(),
    getTranslations("signIn"),
    searchParams,
  ]);
  return (
    <>
      <h1 className="mb-4 font-display text-title font-bold">{t("inviteTitle")}</h1>
      {status === "signed-out" ? (
        <InviteForm hasLapsed={error === "INVITE_REQUIRED"} />
      ) : (
        <>
          <ForgetSecret />
          <p className="mb-4">{t("alreadySignedIn")}</p>
          <ButtonLink href="/jobs">{t("goToApp")}</ButtonLink>
        </>
      )}
    </>
  );
}
