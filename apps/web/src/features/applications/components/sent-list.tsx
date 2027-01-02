import type { SentApplication } from "@jobdash/core";
import { Info } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { usePlace } from "@/features/jobs/components/job-facts";
import { formatDay } from "@/i18n/format-date";
import { DaysAgo } from "./days-ago";
import { TrackingStrip } from "./tracking-strip";

/** The applications that are going on. `today` is the server's, until the browser knows better. */
export function SentList({ sent, today }: { sent: SentApplication[]; today: string }) {
  return (
    <ul className="flex flex-col gap-2">
      {sent.map((one) => (
        <SentRow key={one.id} sent={one} today={today} />
      ))}
    </ul>
  );
}

function SentRow({ sent, today }: { sent: SentApplication; today: string }) {
  const { id, job, external, history } = sent;
  const last = history.at(-1);
  return (
    <li
      data-application={id}
      className="grid gap-x-[22px] gap-y-2.5 rounded-sheet border border-line bg-sheet px-4 py-[13px] xl:grid-cols-[minmax(200px,1fr)_minmax(400px,1.7fr)]"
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
      <div className="min-w-0">
        <TrackingStrip history={history} />
        <p className="mt-1.5 flex flex-wrap gap-x-3.5 gap-y-0.5 text-meta text-mute">
          {last && (
            <span>
              <DaysAgo day={last.on} serverDay={today} />
            </span>
          )}
          <GoneSince closedAt={sent.closedAt} />
        </p>
      </div>
    </li>
  );
}

/** The company, and where the job is if we know. */
export function Whose({ sent: { job, external } }: { sent: SentApplication }) {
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
