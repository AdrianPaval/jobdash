import {
  EXTERNAL_JOB_LIMITS,
  MAX_NOTES,
  NO_REPLY_AFTER_DAYS,
  type Application,
  type JobDetail,
  type SentApplication,
} from "@jobdash/core";
import { ArrowLeft, ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NextIntlClientProvider, useLocale, useTranslations } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { cache, type ReactNode } from "react";
import { romeDay } from "@/features/applications/calendar";
import { ChangeCv } from "@/features/applications/components/change-cv";
import { DeleteApplication } from "@/features/applications/components/delete-application";
import { EditHistory } from "@/features/applications/components/edit-history";
import { EditJobHere } from "@/features/applications/components/external-job";
import { MarkSentHere } from "@/features/applications/components/mark-sent-here";
import { NextStepCard } from "@/features/applications/components/next-step";
import { Notes } from "@/features/applications/components/notes";
import {
  ExternalTag,
  GoneSince,
  isFinished,
  SinceLastMove,
  Whose,
} from "@/features/applications/components/sent-list";
import { TrackingStrip } from "@/features/applications/components/tracking-strip";
import { WhatNext } from "@/features/applications/components/what-next";
import { CvTags } from "@/features/cv/components/cv-tags";
import { SOURCE_LINK, SourceLinks } from "@/features/jobs/components/source-links";
import { PageHeader } from "@/features/shell/components/page-header";
import { formatDate } from "@/i18n/format-date";
import { requireSignedIn } from "@/server/auth/get-auth";
import { getActor } from "@/server/get-actor";
import { getCore } from "@/server/get-core";
import { getCvChoices } from "@/server/get-cv-choices";
import { ButtonLink, buttonClass } from "@/ui/button";
import { SECTION_HEADING } from "@/ui/section-heading";

/** Takes the focus when the button that was pressed is gone. */
const TITLE_ID = "application";

/** For the page and its title. */
const getApplication = cache(async (id: string) => {
  const actor = await getActor();
  const found = actor && (await getCore().as(actor).applications.get({ id }));
  return found?.ok ? found.value : null;
});

type Props = PageProps<"/applications/[id]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const sent = await getApplication((await params).id);
  return {
    title: (sent?.job ?? sent?.external)?.title ?? (await getTranslations("shell"))("applications"),
  };
}

export default async function ApplicationPage({ params }: Props) {
  await requireSignedIn();
  const actor = await getActor();
  const sent = await getApplication((await params).id);
  if (!actor || !sent) notFound();
  const { id, job, external, history } = sent;
  const isSaved = sent.status === "saved";
  const today = romeDay();
  const isOver = isFinished(sent);
  const list = isSaved ? "/apply-next" : `/applications${isOver ? "?view=finished" : ""}`;
  const [detail, cvs, t, tShell, { applications, applyNext, cvs: cvTexts, errors }] =
    await Promise.all([
      job && getCore().as(actor).jobs.detail({ id: job.id }),
      getCvChoices(),
      getTranslations("applications"),
      getTranslations("shell"),
      getMessages(),
    ]);
  const { title, company } = job ?? external;
  const { idle, saving, saved, retrying, refused, leaveUnsaved } = cvTexts;
  const autosave = { idle, saving, saved, retrying, refused, leaveUnsaved };
  return (
    <NextIntlClientProvider messages={{ applications, applyNext, errors, cvs: autosave }}>
      <div className="max-w-[1180px]">
        <Link
          href={list}
          className="mb-1 inline-flex min-h-8 items-center gap-1.5 font-semibold hover:underline phone:min-h-10"
        >
          <ArrowLeft aria-hidden size={16} />
          {isSaved ? tShell("applyNext") : t("all")}
        </Link>
        <PageHeader id={TITLE_ID} title={title} />
        <p className="-mt-2 mb-4 flex flex-wrap items-center gap-x-1 gap-y-0.5 text-mute">
          <span className="[overflow-wrap:anywhere]">
            <Whose sent={sent} />
          </span>
          {external && <ExternalTag />}
          {!isSaved && (
            <>
              <span aria-hidden>·</span>
              <SinceLastMove sent={sent} today={today} quietAfter={NO_REPLY_AFTER_DAYS} />
            </>
          )}
        </p>
        {!isOver && <NextStepCard id={id} nextStep={sent.nextStep} serverDay={today} />}
        {isSaved ? (
          <Card title={t("history")}>
            <p className="mb-3">{t("notSentYet")}</p>
            <MarkSentHere target={{ id }} {...{ title, company, cvs }} titleId={TITLE_ID} />
          </Card>
        ) : (
          <Card
            title={t("history")}
            action={<EditHistory {...{ id, title, company, history }} titleId={TITLE_ID} />}
          >
            <TrackingStrip history={history} />
            <WhatNext id={id} history={history} />
          </Card>
        )}
        {/* On a phone: the CV, the notes, the job, and last the way to delete it all. */}
        <div
          className={`mt-3.5 grid items-start gap-3.5 ${isSaved ? "" : "lg:grid-cols-[minmax(0,1fr)_340px] lg:grid-rows-[auto_1fr]"}`}
        >
          {!isSaved && (
            <div className="lg:col-start-2">
              <CvSent
                id={id}
                cv={sent.cv}
                change={<ChangeCv {...{ id, title, company, cvs }} recorded={sent.cv} />}
              />
            </div>
          )}
          <div className="grid min-w-0 gap-3.5 lg:col-start-1 lg:row-span-2 lg:row-start-1">
            <Notes id={id} notes={sent.notes ?? ""} max={MAX_NOTES} />
            <TheJob sent={sent} detail={detail?.ok ? detail.value : null} />
          </div>
          {!isSaved && (
            <div className="lg:col-start-2">
              <DeleteApplication id={id} hasCv={sent.cv !== null} list={list} />
            </div>
          )}
        </div>
      </div>
    </NextIntlClientProvider>
  );
}

type CardProps = { title: string; action?: ReactNode; children: ReactNode };

function Card({ title, action, children }: CardProps) {
  return (
    <section className="rounded-sheet border border-line bg-sheet px-[18px] py-4">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-x-3">
        <h2 className={SECTION_HEADING}>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function CvSent({ id, cv, change }: Pick<SentApplication, "id" | "cv"> & { change: ReactNode }) {
  const t = useTranslations("applications");
  const locale = useLocale();
  return (
    <Card title={t("cvSent")}>
      {cv ? (
        <>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">{cv.name}</span>
            <CvTags language={cv.language} isActive={false} />
          </p>
          <p className="mt-1 text-meta text-mute">
            {t("recorded", { date: formatDate(cv.recordedAt, locale) })}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link
              href={`/applications/${id}/cv`}
              className={buttonClass({ size: "small", className: "phone:min-h-10" })}
            >
              {t("viewCv")}
            </Link>
            {change}
          </div>
        </>
      ) : (
        <>
          <p className="mb-3 text-mute">{t("noCv")}</p>
          {change}
        </>
      )}
    </Card>
  );
}

function TheJob({ sent, detail }: { sent: Application; detail: JobDetail | null }) {
  const t = useTranslations("applications");
  const tJobs = useTranslations("jobs");
  const { id, job, external, closedAt } = sent;
  const posting = closedAt ? null : (job?.applyUrl ?? external?.url);
  return (
    <Card title={t("theJob")}>
      {closedAt && (
        <div className="mb-3">
          <p className="font-semibold">
            <GoneSince closedAt={closedAt} />
          </p>
          {sent.status !== "saved" && !isFinished(sent) && (
            <p className="max-w-[65ch] text-meta text-mute">{t("goneWhy")}</p>
          )}
        </div>
      )}
      {job && (
        <p className="text-meta text-mute">
          <SourceLinks
            job={job}
            link={({ source, url, rel }) => (
              <a href={url} rel={rel} target="_blank" className={SOURCE_LINK}>
                {source}
                <span className="sr-only"> ({tJobs("newTab")})</span>
              </a>
            )}
          />
        </p>
      )}
      {external && <p className="max-w-[65ch] text-meta text-mute">{t("externalWhy")}</p>}
      {detail?.descriptionHtml ? (
        <details className="mt-2">
          <summary className="min-h-8 cursor-pointer py-1 font-semibold">
            {t("readPosting")}
          </summary>
          {/* Sanitised to an allowlist when it was stored (ADR 0016). */}
          <div
            className="description mt-1.5 max-w-[70ch]"
            dangerouslySetInnerHTML={{ __html: detail.descriptionHtml }}
          />
        </details>
      ) : (
        (job ?? closedAt) && <p className="mt-2 text-mute">{t("textGone")}</p>
      )}
      {(external || posting || !closedAt) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {job && (
            <Link href={`/jobs?job=${job.id}`} className={buttonClass({ size: "small" })}>
              {t("seeInSearch")}
            </Link>
          )}
          {external && <EditJobHere {...{ id, external }} limits={EXTERNAL_JOB_LIMITS} />}
          {posting && (
            <ButtonLink
              size="small"
              href={posting}
              rel={job?.attribution.rel ?? "noopener noreferrer"}
              target="_blank"
            >
              {t("openPosting")}
              <span className="sr-only"> ({tJobs("newTab")})</span>
              <ExternalLink aria-hidden size={16} />
            </ButtonLink>
          )}
        </div>
      )}
    </Card>
  );
}
