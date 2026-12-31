import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { BackToAccount } from "@/features/shell/components/back-to-account";
import { SourcesNav } from "@/features/shell/components/owner-nav";
import { PageHeader } from "@/features/shell/components/page-header";
import { SourceList } from "@/features/sources/components/source-list";
import { TaxonomyCredits } from "@/features/sources/components/taxonomy-credits";
import { requireSignedIn } from "@/server/auth/get-auth";
import { getActor } from "@/server/get-actor";
import { getCore } from "@/server/get-core";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("shell"))("sources") };
}

export default async function SourcesPage() {
  await requireSignedIn(); // the page and its layout are built side by side
  const actor = await getActor();
  const sources = actor && (await getCore().as(actor).sources.list());
  if (!actor || !sources?.ok) notFound();
  const t = await getTranslations();
  return (
    <>
      <BackToAccount />
      <PageHeader title={t("shell.sources")} />
      {actor.role === "admin" && <SourcesNav />}
      <p className="mb-3.5 max-w-[65ch] text-pretty text-mute">{t("sources.about")}</p>
      <SourceList sources={sources.value} />
      <TaxonomyCredits />
    </>
  );
}
