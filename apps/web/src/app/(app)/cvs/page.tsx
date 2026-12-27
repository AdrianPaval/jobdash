import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/features/shell/components/empty-state";
import { PageHeader } from "@/features/shell/components/page-header";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("shell"))("cvs") };
}

export default async function CvsPage() {
  const t = await getTranslations();
  return (
    <>
      <PageHeader title={t("shell.cvs")} />
      <EmptyState title={t("cvs.emptyTitle")} text={t("cvs.empty")} />
    </>
  );
}
