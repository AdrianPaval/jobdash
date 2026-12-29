import { DEMO_PERSONA } from "@jobdash/core";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import {
  DisplaySection,
  OwnerInvites,
  SignedInAs,
} from "@/features/account/components/account-sections";
import { SandboxSection } from "@/features/sandbox/components/sandbox-section";
import { PageHeader } from "@/features/shell/components/page-header";
import { requireSignedIn } from "@/server/auth/get-auth";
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

/** Who is signed in, the owner's invites or a guest's sandbox, and the display. Issue 1.12 adds the settings. */
export default async function AccountPage() {
  const { email, role } = await requireSignedIn(); // the page and its layout are built side by side
  const [mine, activeInvites, theme, t, { sandbox, errors }] = await Promise.all([
    getSandbox(),
    countActiveInvites(),
    getTheme(),
    getTranslations("shell"),
    getMessages(),
  ]);
  return (
    <>
      <PageHeader title={t("account")} />
      <div className="flex flex-col gap-4">
        <SignedInAs email={email} role={role} />
        {activeInvites !== null && <OwnerInvites active={activeInvites} />}
        {mine && (
          // Only around this: a provider's texts replace those that the sign-out button needs.
          <NextIntlClientProvider messages={{ sandbox, errors }}>
            <SandboxSection persona={DEMO_PERSONA} sandbox={mine} />
          </NextIntlClientProvider>
        )}
        <DisplaySection theme={theme} />
      </div>
    </>
  );
}
