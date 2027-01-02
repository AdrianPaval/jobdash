import type { Application, SentApplication } from "@jobdash/core";
import { Info } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { usePlace } from "@/features/jobs/components/job-facts";
import { formatDay } from "@/i18n/format-date";
import { DaysAgo } from "./days-ago";
import { NextStepDay } from "./next-step-day";
import { TrackingStrip } from "./tracking-strip";

type Dates = {
  /** The server's, until the browser knows better. */
  today: string;
  /** After how many days without an answer it says so. */
  quietAfter: number;
};

/** Applications that were sent. */
export function SentList({ sent, ...dates }: { sent: SentApplication[] } & Dates) {
  return (
    <ul className="flex flex-col gap-2">
      {sent.map((one) => (
        <SentRow key={one.id} sent={one} {...dates} />
      ))}
    </ul>
  );
}

function SentRow({ sent, ...dates }: { sent: SentApplication } & Dates) {
  const t = useTranslations("applications");
  const { id, job, external, history, nextStep } = sent;
  const isActive = !isFinished(sent);
  return (
    <li
      data-application={id}
      className={`grid gap-x-[22px] gap-y-2.5 rounded-sheet border border-line bg-sheet px-4 py-[13px] ${isActive ? "md:grid-cols-[minmax(0,1fr)_170px] xl:grid-cols-[minmax(200px,1fr)_minmax(400px,1.7fr)_170px]" : "xl:grid-cols-[minmax(200px,1fr)_minmax(400px,1.7fr)]"}`}
    >
      <div className="min-w-0">
        <p className="text-row-title font-bold break-words">
          <Link href={`/applications/${id}`} className="inline-block py-[3px] hover:underline">
            {(job ?? external).title}
          </Link>{" "}
          {external && <ExternalTag />}
        </p>
        <p className="text-meta break-words text-mute">
          <Whose sent={sent} />
        </p>
      </div>
      <div className={`min-w-0 ${isActive ? "md:max-xl:row-start-2" : ""}`}>
        <TrackingStrip history={history} isFolded />
        <p className="mt-1.5 flex flex-wrap gap-x-3.5 gap-y-0.5 text-meta text-mute">
          <SinceLastMove sent={sent} {...dates} />
          {isActive && <GoneSince closedAt={sent.closedAt} />}
        </p>
      </div>
      {isActive && (
        <div
          data-next-step
          className="min-w-0 max-md:border-t max-md:border-line-soft max-md:pt-2.5 md:max-xl:row-span-2 md:max-xl:row-start-1 md:max-xl:col-start-2"
        >
          <span className="sr-only">{t("nextStep")}: </span>
          {nextStep ? (
            <NextStepDay nextStep={nextStep} serverDay={dates.today} size="row" />
          ) : (
            <p className="text-meta text-mute">{t("noNext")}</p>
          )}
        </div>
      )}
    </li>
  );
}

export const isFinished = ({ status }: Application) =>
  status === "rejected" || status === "withdrawn";

/** How long ago the last move was, or for how long there has been no reply. */
export function SinceLastMove({ sent, today, quietAfter }: { sent: SentApplication } & Dates) {
  const last = sent.history.at(-1);
  return (
    last && (
      <span>
        <DaysAgo
          day={last.on}
          serverDay={today}
          quietAfter={last.status === "applied" ? quietAfter : undefined}
        />
      </span>
    )
  );
}

/** The company, and where the job is if we know. */
export function Whose({ sent: { job, external } }: { sent: Application }) {
  return job ? <CompanyAndPlace job={job} /> : external.company;
}

function CompanyAndPlace({ job }: { job: NonNullable<SentApplication["job"]> }) {
  return [job.company, usePlace(job)].filter(Boolean).join(" · ");
}

export function ExternalTag() {
  const t = useTranslations("applyNext");
  return (
    <span className="inline-block rounded-tag border border-line px-1 align-[1px] text-tag font-bold text-mute">
      {t("external")}
    </span>
  );
}

/** "No longer listed since 12 Dec", on a job that closed. */
export function GoneSince({ closedAt }: { closedAt: Date | null }) {
  const t = useTranslations("applyNext");
  const locale = useLocale();
  if (!closedAt) return null;
  return (
    <span className="inline-flex items-center gap-1">
      <Info aria-hidden size={14} className="flex-none" />
      {t("goneSince", { date: formatDay(closedAt, locale) })}
    </span>
  );
}
