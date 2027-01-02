import { DEMO_PERSONA } from "@jobdash/core";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { getEnv } from "@/env";
import { SavingLimits } from "@/features/applications/components/saving";
import { addressOf } from "@/features/jobs/address";
import { DetailPanel } from "@/features/jobs/components/detail-panel";
import { JobDetail } from "@/features/jobs/components/job-detail";
import { Results } from "@/features/jobs/components/results";
import { SearchNavigation } from "@/features/jobs/components/search-navigation";
import { SearchToolbar } from "@/features/jobs/components/search-toolbar";
import { whyNoMatch } from "@/features/jobs/no-cv";
import { readAddress } from "@/features/jobs/schemas";
import { MissingDemoData, WelcomeNote } from "@/features/sandbox/components/welcome-note";
import { demoKindOf } from "@/features/shell/components/demo-label";
import { PageHeader } from "@/features/shell/components/page-header";
import { requireSignedIn } from "@/server/auth/get-auth";
import { getActor } from "@/server/get-actor";
import { getCore } from "@/server/get-core";
import { getCvChoices } from "@/server/get-cv-choices";
import { getMyCvs } from "@/server/get-my-cvs";
import { getSandbox } from "@/server/get-sandbox";
import { getSavedJobs } from "@/server/get-saved-jobs";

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
  const [list, detail, mine, saved, sandbox, cvs] = await Promise.all([
    core.jobs.search(search),
    search.job === null ? null : core.jobs.detail({ id: search.job }),
    getMyCvs(),
    getSavedJobs(),
    getSandbox(),
    search.job === null ? [] : getCvChoices(),
  ]);
  if (!saved) notFound();
  if (!list.ok) notFound();
  const { pages, cv } = list.value;
  if (search.page > pages) redirect(addressOf({ ...search, page: pages })); // jobs close: an old link can be past the end

  const noCv = whyNoMatch(cv, mine?.cvs.length ?? 0);
  const savedJobs = new Map(saved.jobs.map((one) => [one.jobId, one]));
  const sentJobs = new Map(saved.sent.map((one) => [one.jobId, one]));
  const sentJob = detail?.ok ? sentJobs.get(detail.value.id) : undefined;
  const sent = sentJob && (await core.applications.get({ id: sentJob.id }));
  const { APP_ENV: environment } = getEnv();
  const [t, { jobs, applications, applyNext, errors, sandbox: sandboxTexts }] = await Promise.all([
    getTranslations(),
    getMessages(),
  ]);
  return (
    <NextIntlClientProvider
      messages={{ jobs, applications, applyNext, errors, sandbox: sandboxTexts }}
    >
      <SavingLimits cap={saved.cap} isDemo={actor.role === "user"}>
        <SearchNavigation search={search}>
          <div className="lg:-mr-[calc(24px+env(safe-area-inset-right))] lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
            <div className="min-w-0">
              <PageHeader title={t("shell.search")} />
              {sandbox?.isWelcomeOpen && (
                <WelcomeNote
                  persona={DEMO_PERSONA}
                  deletesOn={sandbox.deletesOn}
                  hasSampleJobs={environment !== "production"}
                />
              )}
              {sandbox?.isEmpty && !sandbox.isSeeded && <MissingDemoData />}
              {noCv?.why === "inactive" && (
                <p className="mb-3">
                  {t("jobs.inactive")}{" "}
                  <Link
                    href="/cvs"
                    className="inline-block py-1 font-semibold underline underline-offset-2"
                  >
                    {t("shell.chooseCv")}
                  </Link>
                </p>
              )}
              <SearchToolbar />
              <Results
                search={search}
                list={list.value}
                noCv={noCv}
                saved={savedJobs}
                sent={sentJobs}
                demo={demoKindOf(environment, actor.role)}
              />
            </div>
            <DetailPanel title={detail?.ok ? detail.value.title : t("jobs.goneTitle")}>
              {detail?.ok ? (
                <JobDetail
                  job={detail.value}
                  cv={cv}
                  noCv={noCv}
                  saved={savedJobs.get(detail.value.id) ?? null}
                  sent={sentJob && sent?.ok ? { ...sentJob, history: sent.value.history } : null}
                  cvs={cvs}
                />
              ) : (
                <p className="mt-1.5 text-mute">{t("jobs.gone")}</p>
              )}
            </DetailPanel>
          </div>
        </SearchNavigation>
      </SavingLimits>
    </NextIntlClientProvider>
  );
}
