import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/features/shell/components/empty-state";
import { PageHeader } from "@/features/shell/components/page-header";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("shell"))("search") };
}

export default async function JobsPage() {
  const t = await getTranslations();
  return (
    <>
      <PageHeader title={t("shell.search")} />
      <EmptyState title={t("jobs.emptyTitle")} text={t("jobs.empty")} />
    </>
  );
}
