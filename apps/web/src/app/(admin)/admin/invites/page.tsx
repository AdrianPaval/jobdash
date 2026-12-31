import { INVITE_DAYS, MAX_INVITE_USES } from "@jobdash/core/schemas";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { InviteList } from "@/features/invites/components/invite-list";
import { NewInvite } from "@/features/invites/components/new-invite";
import { PeopleNav } from "@/features/shell/components/owner-nav";
import { PageHeader } from "@/features/shell/components/page-header";
import { requireOwner } from "@/server/auth/get-auth";
import { getActor } from "@/server/get-actor";
import { getCore } from "@/server/get-core";

export async function generateMetadata(): Promise<Metadata> {
  await requireOwner();
  return { title: (await getTranslations("admin"))("invites") };
}

export default async function InvitesPage() {
  await requireOwner();
  const actor = await getActor();
  const invites = actor && (await getCore().as(actor).admin.invites.list());
  if (!invites?.ok) notFound();
  const t = await getTranslations("admin");
  const { admin, errors, invites: texts } = await getMessages();
  return (
    <>
      <PeopleNav />
      <PageHeader title={t("invites")} />
      <NextIntlClientProvider messages={{ admin, errors, invites: texts }}>
        <NewInvite dayChoices={INVITE_DAYS} mostUses={MAX_INVITE_USES} />
        <InviteList invites={invites.value} />
      </NextIntlClientProvider>
    </>
  );
}
