import { DEMO_PERSONA } from "@jobdash/core";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import {
  DisplaySection,
  JobSources,
  OwnerAi,
  OwnerInvites,
  SignedInAs,
  SignInSection,
  YourData,
} from "@/features/account/components/account-sections";
import { SandboxSection } from "@/features/sandbox/components/sandbox-section";
import { PageHeader } from "@/features/shell/components/page-header";
import { getGitHub, requireSignedIn } from "@/server/auth/get-auth";
import { getTheme } from "@/server/display-settings";
import { getActor } from "@/server/get-actor";
import { getCore } from "@/server/get-core";
import { getSandbox } from "@/server/get-sandbox";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("shell"))("account") };
}

/** How many invites can still be used. Null for everyone but the owner. */
async function countActiveInvites() {
  const actor = await getActor();
  if (actor?.role !== "admin") return null;
  const invites = await getCore().as(actor).admin.invites.list();
  return invites.ok ? invites.value.filter(({ status }) => status === "active").length : null;
}

async function getSignInMethods() {
  const actor = await getActor();
  const methods = actor && (await getCore().as(actor).account.signInMethods());
  return methods?.ok ? methods.value : null;
}

/** Who is signed in and how, the owner's invites or a guest's sandbox, the sources, their data, and the display. */
export default async function AccountPage({ searchParams }: PageProps<"/account">) {
  const { email, role } = await requireSignedIn(); // the page and its layout are built side by side
  const [mine, activeInvites, methods, theme, t, messages, { error }] = await Promise.all([
    getSandbox(),
    countActiveInvites(),
    getSignInMethods(),
    getTheme(),
    getTranslations("shell"),
    getMessages(),
    searchParams,
  ]);
  const { sandbox, errors, signIn, accountSettings } = messages;
  const isOwner = role === "admin";
  return (
    <>
      <PageHeader title={t("account")} />
      <div className="flex flex-col gap-4">
        <SignedInAs email={email} role={role} />
        {activeInvites !== null && <OwnerInvites active={activeInvites} />}
        {isOwner && <OwnerAi />}
        {mine && (
          // Only around this: a provider's texts replace those that the sign-out button needs.
          <NextIntlClientProvider messages={{ sandbox, errors }}>
            <SandboxSection persona={DEMO_PERSONA} sandbox={mine} />
          </NextIntlClientProvider>
        )}
        <JobSources isOwner={isOwner} />
        {/* Not the `account` group: it tells of the owner's pages, and the browser gets all of it. */}
        <NextIntlClientProvider messages={{ accountSettings, signIn, errors }}>
          {methods && (
            <SignInSection
              methods={methods}
              isOwner={isOwner}
              canLinkGitHub={getGitHub() !== undefined}
              error={typeof error === "string" ? error : undefined}
            />
          )}
          <YourData isOwner={isOwner} />
        </NextIntlClientProvider>
        <DisplaySection theme={theme} />
      </div>
    </>
  );
}
