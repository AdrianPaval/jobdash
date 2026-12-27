import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/features/shell/components/empty-state";
import { PageHeader } from "@/features/shell/components/page-header";
import { requireOwner } from "@/server/auth/get-auth";

// Next builds the title, the page and its layout side by side, so each of them checks. Otherwise the
// 404 could carry the title or the text of a page that it should hide.
export async function generateMetadata(): Promise<Metadata> {
  await requireOwner();
  return { title: (await getTranslations("admin"))("title") };
}

export default async function AdminPage() {
  await requireOwner();
  const t = await getTranslations("admin");
  return (
    <>
      <PageHeader title={t("title")} />
      <EmptyState title={t("emptyTitle")} text={t("empty")} />
    </>
  );
}
