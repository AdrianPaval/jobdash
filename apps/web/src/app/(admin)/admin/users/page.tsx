import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { UserList } from "@/features/users/components/user-list";
import { PeopleNav } from "@/features/shell/components/owner-nav";
import { PageHeader } from "@/features/shell/components/page-header";
import { requireOwner } from "@/server/auth/get-auth";
import { getActor } from "@/server/get-actor";
import { getCore } from "@/server/get-core";

const HEADING_ID = "users";

export async function generateMetadata(): Promise<Metadata> {
  await requireOwner();
  return { title: (await getTranslations("admin"))("users") };
}

export default async function UsersPage() {
  await requireOwner();
  const actor = await getActor();
  const users = actor && (await getCore().as(actor).admin.users.list());
  if (!users?.ok) notFound();
  const t = await getTranslations();
  const { admin, errors, users: texts } = await getMessages();
  return (
    <>
      <PeopleNav />
      <PageHeader title={t("admin.users")} id={HEADING_ID} />
      <p className="mb-3.5 max-w-[65ch] text-pretty text-mute">{t("users.about")}</p>
      <NextIntlClientProvider messages={{ admin, errors, users: texts }}>
        <UserList users={users.value} headingId={HEADING_ID} />
      </NextIntlClientProvider>
    </>
  );
}
