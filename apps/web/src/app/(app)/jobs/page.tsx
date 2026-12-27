import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { getEnv } from "@/env";
import { addressOf } from "@/features/jobs/address";
import { DetailPanel } from "@/features/jobs/components/detail-panel";
import { JobDetail } from "@/features/jobs/components/job-detail";
import { Results } from "@/features/jobs/components/results";
import { SearchNavigation } from "@/features/jobs/components/search-navigation";
import { SearchToolbar } from "@/features/jobs/components/search-toolbar";
import { readAddress } from "@/features/jobs/schemas";
import { PageHeader } from "@/features/shell/components/page-header";
import { requireSignedIn } from "@/server/auth/get-auth";
import { getActor } from "@/server/get-actor";
import { getCore } from "@/server/get-core";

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
      <SearchNavigation search={search}>
        <div className="lg:-mr-[calc(24px+env(safe-area-inset-right))] lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
          <div className="min-w-0">
            <PageHeader title={t("shell.search")} />
            <SearchToolbar />
            <Results search={search} list={list.value} isDemo={getEnv().APP_ENV !== "production"} />
          </div>
          <DetailPanel title={detail?.ok ? detail.value.title : t("jobs.goneTitle")}>
            {detail?.ok ? (
              <JobDetail job={detail.value} />
            ) : (
              <p className="mt-1.5 text-mute">{t("jobs.gone")}</p>
            )}
          </DetailPanel>
        </div>
      </SearchNavigation>
    </NextIntlClientProvider>
  );
}
