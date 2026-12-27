import type { JobRow } from "@jobdash/core";
import { ChevronDown, ChevronUp, ExternalLink } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { buttonClass } from "@/ui/button";
import { addressOf, changed, FIRST_DIRECTION, type SearchAddress } from "../address";
import { NewTag, PostedOn, usePlace } from "./job-facts";
import { JobRows, OpenJobLink, RowLink } from "./job-rows";

type Props = { jobs: JobRow[]; search: SearchAddress };

/** Jobs as a table, or on a phone as a list. Only one of the two is ever on the page for a reader. */
export function JobList({ jobs, search }: Props) {
  return (
    <JobRows ids={jobs.map(({ id }) => id)} openJob={search.job}>
      <JobTable jobs={jobs} search={search} />
      <SortPills search={search} />
      <ul className="divide-y divide-line-soft rounded-sheet border border-line bg-sheet md:hidden">
        {jobs.map((job) => (
          <li key={job.id} data-row={job.id} className={`${ROW} flex items-start gap-2.5 p-3`}>
            <div className="min-w-0 flex-1">
              <JobTitle job={job} search={search} />
              <p className="mt-0.5 text-meta text-mute">
                <PostedOn date={job.postedAt} />
              </p>
            </div>
            <ApplyLink job={job} />
          </li>
        ))}
      </ul>
    </JobRows>
  );
}

const ROW =
  "cursor-pointer hover:bg-hover has-[[aria-current=true]]:bg-selected has-[[data-job]:focus-visible]:outline-2 has-[[data-job]:focus-visible]:-outline-offset-2 has-[[data-job]:focus-visible]:outline-focus";
const HEAD = "border-b border-line px-3 py-1 text-label font-semibold whitespace-nowrap text-mute";
const CELL = "px-3 py-[11px] align-top";

function JobTable({ jobs, search }: Props) {
  const t = useTranslations("jobs");
  return (
    <div className="rounded-sheet border border-line bg-sheet max-md:hidden">
      <table className="w-full text-left">
        <caption className="sr-only">{t("caption")}</caption>
        <thead>
          <tr>
            <SortHead by="title" search={search} />
            <SortHead by="company" search={search} className="max-2xl:hidden" />
            <th className={`${HEAD} max-2xl:hidden`}>{t("where")}</th>
            <SortHead by="posted" search={search} />
            <th className={HEAD}>
              <span className="sr-only">{t("apply")}</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line-soft">
          {jobs.map((job) => (
            <tr key={job.id} data-row={job.id} className={ROW}>
              <td className={CELL}>
                <JobTitle job={job} search={search} hasColumns />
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

type SortKey = SearchAddress["sort"];

/** Where a sort control leads: the column's own first order, or the other way if it is on already. */
function sortBy(by: SortKey, search: SearchAddress) {
  const isOn = search.sort === by;
  const direction = !isOn ? FIRST_DIRECTION[by] : search.direction === "asc" ? "desc" : "asc";
  return { isOn, href: changed(search, { sort: by, direction }) };
}

type SortHeadProps = { by: SortKey; search: SearchAddress; className?: string };

function SortHead({ by, search, className = "" }: SortHeadProps) {
  const t = useTranslations("jobs");
  const { isOn, href } = sortBy(by, search);
  const isUp = isOn ? search.direction === "asc" : FIRST_DIRECTION[by] === "asc";
  const Chevron = isUp ? ChevronUp : ChevronDown;
  return (
    <th
      aria-sort={isOn ? (isUp ? "ascending" : "descending") : undefined}
      className={`${HEAD} ${className}`}
    >
      <Link
        href={href}
        scroll={false}
        prefetch={false}
        className={`group inline-flex min-h-7 items-center gap-1 ${isOn ? "text-ink" : ""}`}
      >
        {t(by)}
        <Chevron
          aria-hidden
          size={14}
          className={
            isOn ? "" : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
          }
        />
      </Link>
    </th>
  );
}

/** The phone's sort headers. */
function SortPills({ search }: { search: SearchAddress }) {
  const t = useTranslations("jobs");
  return (
    <div role="group" aria-label={t("sortBy")} className="mb-2.5 flex flex-wrap gap-2 md:hidden">
      {(["posted", "title", "company"] as const).map((by) => {
        const { isOn, href } = sortBy(by, search);
        const Chevron = search.direction === "asc" ? ChevronUp : ChevronDown;
        return (
          <Link
            key={by}
            href={href}
            scroll={false}
            prefetch={false}
            aria-current={isOn ? "true" : undefined}
            className="inline-flex min-h-8 flex-none items-center gap-1 rounded-pill border border-line bg-sheet px-3 text-label font-semibold text-mute aria-[current=true]:border-button-ink aria-[current=true]:text-ink"
          >
            {t(by)}
            {isOn && (
              <>
                <Chevron aria-hidden size={14} />
                <span className="sr-only">
                  , {t(search.direction === "asc" ? "ascending" : "descending")}
                </span>
              </>
            )}
          </Link>
        );
      })}
    </div>
  );
}

type TitleProps = { job: JobRow; search: SearchAddress; hasColumns?: boolean };

/** The title, with below it what has no column of its own at this width, and the source. */
function JobTitle({ job, search, hasColumns }: TitleProps) {
  const t = useTranslations("jobs");
  const where = usePlace(job);
  const { source, url, rel } = job.attribution;
  return (
    <>
      <p className="text-row-title font-bold break-words">
        <OpenJobLink
          job={job.id}
          href={addressOf({ ...search, job: job.id })}
          replace={search.job !== null}
          aria-current={search.job === job.id ? "true" : undefined}
          className="py-1 outline-none"
        >
          {job.title}
        </OpenJobLink>{" "}
        {job.isNew && <NewTag />}
      </p>
      <p className={`text-meta text-mute ${hasColumns ? "2xl:hidden" : ""}`}>
        {[job.company, where].filter(Boolean).join(" · ")}
      </p>
      <p className="text-meta text-mute">
        {t("source")}{" "}
        <RowLink
          job={job.id}
          href={url}
          rel={rel}
          target="_blank"
          className="inline-block min-w-6 leading-6 font-semibold text-ink underline underline-offset-2"
        >
          {source}
          <span className="sr-only">
            : {job.title} ({t("newTab")})
          </span>
        </RowLink>
      </p>
    </>
  );
}

function Where({ job }: { job: JobRow }) {
  const t = useTranslations("jobs");
  return usePlace(job) || <span className="text-mute">{t("noPlace")}</span>;
}

function ApplyLink({ job }: { job: JobRow }) {
  const t = useTranslations("jobs");
  return (
    <RowLink
      job={job.id}
      href={job.applyUrl}
      rel={job.attribution.rel}
      target="_blank"
      className={buttonClass({ size: "small" })}
    >
      {t("apply")}
      <span className="sr-only">
        : {job.title} ({t("newTab")})
      </span>
      <ExternalLink aria-hidden size={16} />
    </RowLink>
  );
}
