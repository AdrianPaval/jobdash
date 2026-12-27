import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { getEnv } from "@/env";
import { JobList } from "@/features/jobs/components/job-list";
import { Pages } from "@/features/jobs/components/pages";
import { DemoLabel } from "@/features/shell/components/demo-label";
import { EmptyState } from "@/features/shell/components/empty-state";
import { PageHeader } from "@/features/shell/components/page-header";
import { requireSignedIn } from "@/server/auth/get-auth";
import { getActor } from "@/server/get-actor";
import { getCore } from "@/server/get-core";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("shell"))("search") };
}

/** Anything that isn't a page number shows the first page. */
const pageSchema = z.coerce.number().int().min(1).max(100_000).catch(1);

export default async function JobsPage({ searchParams }: PageProps<"/jobs">) {
  await requireSignedIn(); // the page and its layout are built side by side
  const actor = await getActor();
  const page = pageSchema.parse((await searchParams).page);
  const list = actor && (await getCore().as(actor).jobs.list({ page }));
  if (!list?.ok) notFound();
  const { jobs, total, pages, from, to } = list.value;
  if (page > pages) redirect(`/jobs?page=${pages}`); // jobs close, so an old link can be past the end
  const t = await getTranslations();
  return (
    <>
      <PageHeader title={t("shell.search")} />
      <p className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-meta text-mute">
        {total > 0 && (
          <span>
            {pages > 1 ? t("jobs.range", { from, to, total }) : t("jobs.count", { total })}
          </span>
        )}
        {getEnv().APP_ENV !== "production" && <DemoLabel />}
      </p>
      {jobs.length > 0 ? (
        <>
          <JobList jobs={jobs} />
          <Pages page={page} pages={pages} />
        </>
      ) : (
        <EmptyState title={t("jobs.emptyTitle")} text={t("jobs.empty")} />
      )}
    </>
  );
}
