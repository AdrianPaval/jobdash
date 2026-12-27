import type { JobRow } from "@jobdash/core";
import { ExternalLink } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { formatDate } from "@/i18n/format-date";
import { ButtonLink } from "@/ui/button";

/** Jobs as a table, or on a phone as a list. Only one of the two is ever on the page for a reader. */
export function JobList({ jobs }: { jobs: JobRow[] }) {
  return (
    <>
      <JobTable jobs={jobs} />
      <ul className="divide-y divide-line-soft rounded-sheet border border-line bg-sheet md:hidden">
        {jobs.map((job) => (
          <li key={job.id} className="flex items-start gap-2.5 p-3">
            <div className="min-w-0 flex-1">
              <JobTitle job={job} />
              <p className="mt-0.5 text-meta text-mute">
                <PostedOn date={job.postedAt} />
              </p>
            </div>
            <ApplyLink job={job} />
          </li>
        ))}
      </ul>
    </>
  );
}

const HEAD =
  "border-b border-line px-3 py-2.5 text-label font-semibold whitespace-nowrap text-mute";
const CELL = "px-3 py-[11px] align-top";

function JobTable({ jobs }: { jobs: JobRow[] }) {
  const t = useTranslations("jobs");
  return (
    <div className="rounded-sheet border border-line bg-sheet max-md:hidden">
      <table className="w-full text-left">
        <caption className="sr-only">{t("caption")}</caption>
        <thead>
          <tr>
            <th className={HEAD}>{t("title")}</th>
            <th className={`${HEAD} max-2xl:hidden`}>{t("company")}</th>
            <th className={`${HEAD} max-2xl:hidden`}>{t("where")}</th>
            <th className={HEAD}>{t("posted")}</th>
            <th className={HEAD}>
              <span className="sr-only">{t("apply")}</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line-soft">
          {jobs.map((job) => (
            <tr key={job.id} className="hover:bg-hover">
              <td className={CELL}>
                <JobTitle job={job} hasColumns />
              </td>
              <td className={`${CELL} max-2xl:hidden`}>{job.company}</td>
              <td className={`${CELL} max-2xl:hidden`}>
                <Where job={job} />
              </td>
              <td className={`${CELL} whitespace-nowrap`}>
                <PostedOn date={job.postedAt} />
              </td>
              <td className={`${CELL} text-right`}>
                <ApplyLink job={job} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The title, with below it what has no column of its own at this width, and the source. */
function JobTitle({ job, hasColumns }: { job: JobRow; hasColumns?: boolean }) {
  const t = useTranslations("jobs");
  const where = usePlace(job);
  const { source, url, rel } = job.attribution;
  return (
    <>
      <p className="text-row-title font-bold break-words">{job.title}</p>
      <p className={`mt-0.5 text-meta text-mute ${hasColumns ? "2xl:hidden" : ""}`}>
        {[job.company, where].filter(Boolean).join(" · ")}
      </p>
      <p className="text-meta text-mute">
        {t("source")}{" "}
        <a
          href={url}
          rel={rel}
          target="_blank"
          className="inline-block min-w-6 leading-6 font-semibold text-ink underline underline-offset-2"
        >
          {source}
          <span className="sr-only">
            : {job.title} ({t("newTab")})
          </span>
        </a>
      </p>
    </>
  );
}

/** Such as "Hybrid · Milano, IT", or nothing if the posting doesn't say. */
function usePlace({ workMode, location }: JobRow) {
  const t = useTranslations("jobs.workMode");
  return [workMode === "unknown" ? null : t(workMode), location].filter(Boolean).join(" · ");
}

function Where({ job }: { job: JobRow }) {
  const t = useTranslations("jobs");
  return usePlace(job) || <span className="text-mute">{t("noPlace")}</span>;
}

function PostedOn({ date }: { date: Date }) {
  const locale = useLocale();
  return <time dateTime={date.toISOString()}>{formatDate(date, locale)}</time>;
}

function ApplyLink({ job }: { job: JobRow }) {
  const t = useTranslations("jobs");
  return (
    <ButtonLink href={job.applyUrl} rel={job.attribution.rel} target="_blank" size="small">
      {t("apply")}
      <span className="sr-only">
        : {job.title} ({t("newTab")})
      </span>
      <ExternalLink aria-hidden size={16} />
    </ButtonLink>
  );
}
