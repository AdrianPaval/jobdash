import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { ManagedSourceList } from "@/features/ingest/components/managed-sources";
import { StartRun } from "@/features/ingest/components/start-run";
import { SourcesNav } from "@/features/shell/components/owner-nav";
import { PageHeader } from "@/features/shell/components/page-header";
import { requireOwner } from "@/server/auth/get-auth";
import { getActor } from "@/server/get-actor";
import { getCore } from "@/server/get-core";

// Next builds the title, the page and its layout side by side, so each of them checks. Otherwise the
// 404 could carry the title or the text of a page that it should hide.
export async function generateMetadata(): Promise<Metadata> {
  await requireOwner();
  return { title: (await getTranslations("account.sources"))("manage") };
}

export default async function AdminPage() {
  await requireOwner();
  const actor = await getActor();
  const sources = actor && (await getCore().as(actor).admin.sources.list());
  if (!sources?.ok) notFound();
  const t = await getTranslations("shell");
  const { errors, ingest } = await getMessages();
  return (
    <>
      <PageHeader title={t("sources")} />
      <SourcesNav />
      {/* Here and not in the root layout, which sends its texts to every visitor. */}
      <NextIntlClientProvider messages={{ errors, ingest }}>
        <StartRun />
        <ManagedSourceList sources={sources.value} />
      </NextIntlClientProvider>
    </>
  );
}
