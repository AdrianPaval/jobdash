import { EXTERNAL_JOB_LIMITS, NO_REPLY_AFTER_DAYS } from "@jobdash/core";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { romeDay } from "@/features/applications/calendar";
import { AddJob } from "@/features/applications/components/external-job";
import { SavingLimits } from "@/features/applications/components/saving";
import { SentList } from "@/features/applications/components/sent-list";
import { ViewSwitch } from "@/features/applications/components/view-switch";
import { EmptyState } from "@/features/shell/components/empty-state";
import { PageHeader } from "@/features/shell/components/page-header";
import { requireSignedIn } from "@/server/auth/get-auth";
import { getActor } from "@/server/get-actor";
import { getCore } from "@/server/get-core";
import { getCvChoices } from "@/server/get-cv-choices";
import { getSavedJobs } from "@/server/get-saved-jobs";
import { buttonClass } from "@/ui/button";

/** Takes the focus when the page was empty and isn't any more. */
const TITLE_ID = "applications";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("shell"))("applications") };
}

export default async function ApplicationsPage({ searchParams }: PageProps<"/applications">) {
  await requireSignedIn(); // the page and its layout are built side by side
  const actor = await getActor();
  if (!actor) notFound();
  const view = (await searchParams).view === "finished" ? "finished" : "active";
  const [list, saved, cvs, t, shell, { applications, applyNext, errors }] = await Promise.all([
    getCore().as(actor).applications.list({ view }),
    getSavedJobs(),
    getCvChoices(),
    getTranslations("applications"),
    getTranslations("shell"),
    getMessages(),
  ]);
  if (!list.ok || !saved) notFound();
  const { sent, counts } = list.value;
  const hasSaved = saved.jobs.length > 0 || saved.count > 0;
  const isEmpty = counts.active + counts.finished === 0;
  const add = <AddJob limits={EXTERNAL_JOB_LIMITS} cvs={cvs} returnToId={TITLE_ID} />;
  return (
    <NextIntlClientProvider messages={{ applications, applyNext, errors }}>
      <SavingLimits cap={saved.cap} isDemo={actor.role === "user"}>
        <PageHeader id={TITLE_ID} title={shell("applications")} action={!isEmpty && add} />
        {!isEmpty ? (
          <div className="max-w-[1180px]">
            <div className="mb-3 flex flex-wrap items-center gap-x-3.5 gap-y-2">
              <ViewSwitch view={view} counts={counts} />
              {sent.length > 0 && <p className="text-meta text-mute">{t(`hint.${view}`)}</p>}
            </div>
            {sent.length > 0 ? (
              <SentList sent={sent} today={romeDay()} quietAfter={NO_REPLY_AFTER_DAYS} />
            ) : view === "active" ? (
              <EmptyState
                title={t("nothingActive")}
                text={t("allFinished", { count: counts.finished })}
              >
                <Link href="/apply-next" className={buttonClass()}>
                  {t("goToApplyNext")}
                </Link>
              </EmptyState>
            ) : (
              <EmptyState title={t("nothingFinished")} text={t("finishedHere")} />
            )}
          </div>
        ) : (
          <EmptyState
            title={t("emptyTitle")}
            text={t("empty")}
            more={
              <ul className="mt-2.5 list-disc space-y-1 pl-[18px]">
                {(["moves", "next", "copy"] as const).map((point) => (
                  <li key={point}>{t(`emptyPoints.${point}`)}</li>
                ))}
              </ul>
            }
          >
            <Link
              href={hasSaved ? "/apply-next" : "/jobs"}
              className={buttonClass({ variant: "ink" })}
            >
              {t(hasSaved ? "goToApplyNext" : "searchJobs")}
            </Link>
            {add}
          </EmptyState>
        )}
      </SavingLimits>
    </NextIntlClientProvider>
  );
}
