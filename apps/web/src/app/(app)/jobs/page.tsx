import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getEnv } from "@/env";
import { JobList } from "@/features/jobs/components/job-list";
import { DemoLabel } from "@/features/shell/components/demo-label";
import { EmptyState } from "@/features/shell/components/empty-state";
import { PageHeader } from "@/features/shell/components/page-header";
import { requireSignedIn } from "@/server/auth/get-auth";
import { getActor } from "@/server/get-actor";
import { getCore } from "@/server/get-core";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("shell"))("search") };
}

export default async function JobsPage() {
  await requireSignedIn(); // the page and its layout are built side by side
  const actor = await getActor();
  const list = actor && (await getCore().as(actor).jobs.list());
  if (!list?.ok) notFound();
  const { jobs, total } = list.value;
  const t = await getTranslations();
  return (
    <>
      <PageHeader title={t("shell.search")} />
      <p className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-meta text-mute">
        {total > 0 && (
          <span>
            {jobs.length < total
              ? t("jobs.newestOf", { shown: jobs.length, total })
              : t("jobs.count", { total })}
          </span>
        )}
        {getEnv().APP_ENV !== "production" && <DemoLabel />}
      </p>
      {jobs.length > 0 ? (
        <JobList jobs={jobs} />
      ) : (
        <EmptyState title={t("jobs.emptyTitle")} text={t("jobs.empty")} />
      )}
    </>
  );
}
