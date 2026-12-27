import type { JobList as Found } from "@jobdash/core";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getFormatter, getMessages, getTranslations } from "next-intl/server";
import { getEnv } from "@/env";
import { addressOf, changed, scopeName, type SearchAddress } from "@/features/jobs/address";
import { DetailPanel } from "@/features/jobs/components/detail-panel";
import { JobDetail } from "@/features/jobs/components/job-detail";
import { JobList } from "@/features/jobs/components/job-list";
import { Pages } from "@/features/jobs/components/pages";
import { SearchToolbar } from "@/features/jobs/components/search-toolbar";
import { readAddress } from "@/features/jobs/schemas";
import { DemoLabel } from "@/features/shell/components/demo-label";
import { EmptyState } from "@/features/shell/components/empty-state";
import { PageHeader } from "@/features/shell/components/page-header";
import { requireSignedIn } from "@/server/auth/get-auth";
import { getActor } from "@/server/get-actor";
import { getCore } from "@/server/get-core";
import { ButtonLink } from "@/ui/button";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("shell"))("search") };
}

export default async function JobsPage({ searchParams }: PageProps<"/jobs">) {
  await requireSignedIn(); // the page and its layout are built side by side
  const actor = await getActor();
  if (!actor) notFound();
  const core = getCore().as(actor);

  const { scope, rest } = readAddress(await searchParams);
  if (!scope) {
    const saved = await core.account.scope();
    if (!saved.ok) notFound();
    redirect(addressOf({ ...rest, ...saved.value }));
  }
  const search = { ...rest, ...scope };
  const [list, detail] = await Promise.all([
    core.jobs.search(search),
    search.job === null ? null : core.jobs.detail({ id: search.job }),
  ]);
  if (!list.ok) notFound();
  const { pages } = list.value;
  if (search.page > pages) redirect(addressOf({ ...search, page: pages })); // jobs close: an old link can be past the end

  const t = await getTranslations();
  return (
    <NextIntlClientProvider messages={{ jobs: (await getMessages()).jobs }}>
      <div className="lg:-mr-[calc(24px+env(safe-area-inset-right))] lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0">
          <PageHeader title={t("shell.search")} />
          <SearchToolbar search={search} />
          <Results search={search} list={list.value} />
        </div>
        <DetailPanel
          job={search.job}
          closeHref={addressOf({ ...search, job: null })}
          title={detail?.ok ? detail.value.title : t("jobs.goneTitle")}
        >
          {detail?.ok ? (
            <JobDetail job={detail.value} />
          ) : (
            <p className="mt-1.5 text-mute">{t("jobs.gone")}</p>
          )}
        </DetailPanel>
      </div>
    </NextIntlClientProvider>
  );
}

async function Results({ search, list }: { search: SearchAddress; list: Found }) {
  const t = await getTranslations("jobs");
  const format = await getFormatter();
  const { jobs, total, pages, from, to, openJobs, staleSources } = list;
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-meta text-mute">
        <p role="status">
          {pages > 1 ? t("range", { from, to, total }) : t("count", { total })}
          {" · "}
          {t(`scopes.${scopeName(search)}`)}
        </p>
        {total < openJobs && (
          <Link
            href={changed(search, { query: "", remote: false, italy: false })}
            className="font-semibold text-ink underline underline-offset-2 leading-6"
          >
            {t("seeAll", { total: openJobs })}
          </Link>
        )}
        {getEnv().APP_ENV !== "production" && <DemoLabel />}
      </div>
      {staleSources.length > 0 && (
        <p className="mb-3 rounded-sheet border border-line bg-sheet px-3 py-2 text-meta">
          {t("stale", { sources: format.list(staleSources) })}
        </p>
      )}
      {jobs.length > 0 ? (
        <>
          <JobList jobs={jobs} search={search} />
          <Pages search={search} pages={pages} />
        </>
      ) : openJobs === 0 ? (
        <EmptyState title={t("emptyTitle")} text={t("empty")} />
      ) : (
        <EmptyState title={t("noneTitle")} text={t("none")}>
          {search.query && (
            <ButtonLink href={changed(search, { query: "" })}>{t("clearQuery")}</ButtonLink>
          )}
          {(search.remote || search.italy) && (
            <ButtonLink href={changed(search, { remote: false, italy: false })}>
              {t("lookEverywhere")}
            </ButtonLink>
          )}
        </EmptyState>
      )}
    </>
  );
}
