import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/features/shell/components/empty-state";
import { PageHeader } from "@/features/shell/components/page-header";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("shell"))("applyNext") };
}

export default async function ApplyNextPage() {
  const t = await getTranslations();
  return (
    <>
      <PageHeader title={t("shell.applyNext")} />
      <EmptyState title={t("applyNext.emptyTitle")} text={t("applyNext.empty")} />
    </>
  );
}
