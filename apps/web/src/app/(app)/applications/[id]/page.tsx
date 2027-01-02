import type { JobDetail, SentApplication } from "@jobdash/core";
import { ArrowLeft, ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NextIntlClientProvider, useLocale, useTranslations } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { cache, type ReactNode } from "react";
import { romeDay } from "@/features/applications/calendar";
import { DaysAgo } from "@/features/applications/components/days-ago";
import { NotSent } from "@/features/applications/components/not-sent";
import { ExternalTag, GoneSince, Whose } from "@/features/applications/components/sent-list";
import { TrackingStrip } from "@/features/applications/components/tracking-strip";
import { CvTags } from "@/features/cv/components/cv-tags";
import { SOURCE_LINK, SourceLinks } from "@/features/jobs/components/source-links";
import { PageHeader } from "@/features/shell/components/page-header";
import { formatDate } from "@/i18n/format-date";
import { requireSignedIn } from "@/server/auth/get-auth";
import { getActor } from "@/server/get-actor";
import { getCore } from "@/server/get-core";
import { ButtonLink, buttonClass } from "@/ui/button";
import { SECTION_HEADING } from "@/ui/section-heading";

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
  const { id, job, external, history, status } = sent;
  const [detail, t, { applications, errors }] = await Promise.all([
    job && getCore().as(actor).jobs.detail({ id: job.id }),
    getTranslations("applications"),
    getMessages(),
  ]);
  const last = history.at(-1);
  return (
    <NextIntlClientProvider messages={{ applications, errors }}>
      <div className="max-w-[1180px]">
        <Link
          href="/applications"
          className="mb-1 inline-flex min-h-8 items-center gap-1.5 font-semibold hover:underline phone:min-h-10"
        >
          <ArrowLeft aria-hidden size={16} />
          {t("all")}
        </Link>
        <PageHeader title={(job ?? external).title} />
        <p className="-mt-2 mb-4 flex flex-wrap items-center gap-x-1 gap-y-0.5 text-mute">
          <span className="[overflow-wrap:anywhere]">
            <Whose sent={sent} />
          </span>
          {external && <ExternalTag />}
          {last && (
            <span>
              · <DaysAgo day={last.on} serverDay={romeDay()} />
            </span>
          )}
        </p>
        <Card title={t("history")}>
          <TrackingStrip history={history} />
          {status === "applied" && history.length === 1 && (
            <div className="mt-3.5 border-t border-line-soft pt-3">
              <NotSent id={id} />
            </div>
          )}
        </Card>
        <div className="mt-3.5 grid items-start gap-3.5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="lg:order-2">
            <CvSent id={id} cv={sent.cv} />
          </div>
          <TheJob sent={sent} detail={detail?.ok ? detail.value : null} />
        </div>
      </div>
    </NextIntlClientProvider>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-sheet border border-line bg-sheet px-[18px] py-4">
      <h2 className={`${SECTION_HEADING} mb-2.5`}>{title}</h2>
      {children}
    </section>
  );
}

function CvSent({ id, cv }: Pick<SentApplication, "id" | "cv">) {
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
          <Link
            href={`/applications/${id}/cv`}
            className={buttonClass({ size: "small", className: "mt-3 phone:min-h-10" })}
          >
            {t("viewCv")}
          </Link>
        </>
      ) : (
        <p className="text-mute">{t("noCv")}</p>
      )}
    </Card>
  );
}

function TheJob({ sent, detail }: { sent: SentApplication; detail: JobDetail | null }) {
  const t = useTranslations("applications");
  const tJobs = useTranslations("jobs");
  const { job, external, closedAt } = sent;
  const posting = closedAt ? null : (job?.applyUrl ?? external?.url);
  return (
    <Card title={t("theJob")}>
      {closedAt && (
        <div className="mb-3">
          <p className="font-semibold">
            <GoneSince closedAt={closedAt} />
          </p>
          <p className="max-w-[65ch] text-meta text-mute">{t("goneWhy")}</p>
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
      {(posting || (job && !closedAt)) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {job && (
            <Link href={`/jobs?job=${job.id}`} className={buttonClass({ size: "small" })}>
              {t("seeInSearch")}
            </Link>
          )}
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
