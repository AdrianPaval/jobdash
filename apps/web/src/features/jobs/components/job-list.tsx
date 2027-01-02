import type { JobList as Found, JobRow, JobSort } from "@jobdash/core";
import { ChevronDown, ChevronUp, ExternalLink } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import {
  SaveInRow,
  SentInRow,
  type SavedJob,
  type SentJob,
} from "@/features/applications/components/save-job";
import { buttonClass } from "@/ui/button";
import { Tooltip } from "@/ui/tooltip";
import { FIRST_DIRECTION, type SearchAddress } from "../address";
import type { NoCv } from "../no-cv";
import { NewTag, PostedOn, usePlace } from "./job-facts";
import { JobRows, OpenJobLink, RowLink } from "./job-rows";
import { MatchCell } from "./match";
import { useShortSalary } from "./salary";
import { SearchLink } from "./search-navigation";
import { SkillChips } from "./skill-chips";
import { SOURCE_LINK, SourceLinks } from "./source-links";

/** The detail panel has the rest. */
const CHIPS_PER_ROW = 8;

type Props = {
  list: Found;
  search: SearchAddress;
  noCv: NoCv | null;
  /** The jobs that the user has saved, by job. */
  saved: Map<number, SavedJob>;
  /** And those that were sent. */
  sent: Map<number, SentJob>;
};

/** Jobs as a table, or on a phone as a list. Only one of the two is ever on the page for a reader. */
export function JobList({ list, search, noCv, saved, sent }: Props) {
  const { jobs } = list;
  return (
    <JobRows ids={jobs.map(({ id }) => id)} openJob={search.job}>
      <JobTable list={list} search={search} noCv={noCv} saved={saved} sent={sent} />
      <SortPills order={list} noCv={noCv} />
      <ul className="divide-y divide-line-soft rounded-sheet border border-line bg-sheet md:hidden">
        {jobs.map((job) => (
          <li key={job.id} data-row={job.id} className={`${ROW} flex items-start gap-2.5 p-3`}>
            <div className="min-w-0 flex-1">
              <JobTitle job={job} search={search} />
              <p className="mt-0.5 text-meta text-mute">
                <PostedOn date={job.postedAt} />
              </p>
            </div>
            <div className="flex flex-none flex-col items-end gap-2">
              <MatchCell match={job.match} noCv={noCv} />
              <ApplyLink job={job} />
              <Mark job={job} saved={saved} sent={sent} />
            </div>
          </li>
        ))}
      </ul>
    </JobRows>
  );
}

/** What the user did with a job: nothing yet, saved it, or sent an application. */
function Mark({ job, saved, sent }: { job: JobRow } & Pick<Props, "saved" | "sent">) {
  const application = sent.get(job.id);
  if (application) return <SentInRow sent={application} title={job.title} />;
  return <SaveInRow jobId={job.id} title={job.title} saved={saved.get(job.id) ?? null} />;
}

const ROW =
  "cursor-pointer hover:bg-hover has-[[aria-current=true]]:bg-selected has-[[data-job]:focus-visible]:outline-2 has-[[data-job]:focus-visible]:-outline-offset-2 has-[[data-job]:focus-visible]:outline-focus";
const HEAD = "border-b border-line px-3 py-1 text-label font-semibold whitespace-nowrap text-mute";
const CELL = "px-3 py-[11px] align-top";

function JobTable({ list, search, noCv, saved, sent }: Props) {
  const t = useTranslations("jobs");
  const tSaved = useTranslations("applyNext");
  return (
    <div className="rounded-sheet border border-line bg-sheet max-md:hidden">
      <table className="w-full text-left">
        <caption className="sr-only">{t("caption")}</caption>
        <thead>
          <tr>
            <SortHead by="title" order={list}>
              <FoldedCompanySort order={list} />
            </SortHead>
            <SortHead by="company" order={list} className="max-2xl:hidden" />
            <th className={`${HEAD} max-2xl:hidden`}>{t("where")}</th>
            <th className={`${HEAD} max-xl:hidden`}>{t("salary.title")}</th>
            {noCv ? (
              <th className={HEAD}>
                <NoMatchSort noCv={noCv} className="min-h-7" />
              </th>
            ) : (
              <SortHead by="match" order={list} />
            )}
            <SortHead by="posted" order={list} />
            <th className={HEAD}>
              <span className="sr-only">{tSaved("column")}</span>
            </th>
            <th className={HEAD}>
              <span className="sr-only">{t("apply")}</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line-soft">
          {list.jobs.map((job) => (
            <tr key={job.id} data-row={job.id} className={ROW}>
              <td className={CELL}>
                <JobTitle job={job} search={search} hasColumns />
              </td>
              <td className={`${CELL} max-2xl:hidden`}>{job.company}</td>
              <td className={`${CELL} max-2xl:hidden`}>
                <Where job={job} />
              </td>
              <td className={`${CELL} max-xl:hidden`}>
                <Salary job={job} />
              </td>
              <td className={CELL}>
                <MatchCell match={job.match} noCv={noCv} />
              </td>
              <td className={`${CELL} whitespace-nowrap`}>
                <PostedOn date={job.postedAt} />
              </td>
              <td className="px-1.5 py-1.5 align-top">
                <Mark job={job} saved={saved} sent={sent} />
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

/** The order that the jobs are in. */
type Order = Pick<Found, "sort" | "direction">;

/** What a sort control changes: to the column's own first order, or the other way if it is on already. */
function sortBy(by: JobSort, order: Order) {
  const isOn = order.sort === by;
  const direction = !isOn ? FIRST_DIRECTION[by] : order.direction === "asc" ? "desc" : "asc";
  return { isOn, changes: { sort: by, direction } as const };
}

type SortHeadProps = {
  by: JobSort;
  order: Order;
  className?: string;
  children?: ReactNode;
};

function SortHead({ by, order, className = "", children }: SortHeadProps) {
  const t = useTranslations("jobs");
  const { isOn, changes } = sortBy(by, order);
  const isUp = isOn ? order.direction === "asc" : FIRST_DIRECTION[by] === "asc";
  const Chevron = isUp ? ChevronUp : ChevronDown;
  return (
    <th
      aria-sort={isOn ? (isUp ? "ascending" : "descending") : undefined}
      className={`${HEAD} ${className}`}
    >
      <SearchLink
        changes={changes}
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
      </SearchLink>
      {children}
    </th>
  );
}

/** Sorts by company where the company has no column of its own and stands below the title. */
function FoldedCompanySort({ order }: { order: Order }) {
  const t = useTranslations("jobs");
  const { isOn, changes } = sortBy("company", order);
  return (
    <SearchLink
      changes={changes}
      aria-current={isOn ? "true" : undefined}
      className="ml-4 inline-flex min-h-7 items-center gap-1 aria-[current=true]:text-ink 2xl:hidden"
    >
      {t("company")}
      {isOn && <SortedNote direction={order.direction} />}
    </SearchLink>
  );
}

/** The order of a sorted column, for controls that aren't a header of their own. */
function SortedNote({ direction }: { direction: Order["direction"] }) {
  const t = useTranslations("jobs");
  const Chevron = direction === "asc" ? ChevronUp : ChevronDown;
  return (
    <>
      <Chevron aria-hidden size={14} />
      <span className="sr-only">, {t(direction === "asc" ? "ascending" : "descending")}</span>
    </>
  );
}

/** The phone's sort headers. */
function SortPills({ order, noCv }: { order: Order; noCv: NoCv | null }) {
  const t = useTranslations("jobs");
  return (
    <div role="group" aria-label={t("sortBy")} className="mb-2.5 flex flex-wrap gap-2 md:hidden">
      {(["match", "posted", "title", "company"] as const).map((by) => {
        const { isOn, changes } = sortBy(by, order);
        return by === "match" && noCv ? (
          <NoMatchSort key={by} noCv={noCv} className={PILL} />
        ) : (
          <SearchLink
            key={by}
            changes={changes}
            aria-current={isOn ? "true" : undefined}
            className={PILL}
          >
            {t(by)}
            {isOn && <SortedNote direction={order.direction} />}
          </SearchLink>
        );
      })}
    </div>
  );
}
const PILL =
  "inline-flex min-h-8 flex-none items-center gap-1 rounded-pill border border-line bg-sheet px-3 text-label font-semibold text-mute aria-[current=true]:border-button-ink aria-[current=true]:text-ink";

/** Stands where the sort by match would be, and says why it does nothing. */
function NoMatchSort({ noCv, className }: { noCv: NoCv; className: string }) {
  const t = useTranslations("jobs");
  const reason = t(`noCv.${noCv.why}`);
  return (
    <Tooltip text={reason} side="top">
      <button type="button" aria-disabled="true" className={`cursor-default ${className}`}>
        {t("match")}
        <span className="sr-only">: {reason}</span>
      </button>
    </Tooltip>
  );
}

type TitleProps = { job: JobRow; search: SearchAddress; hasColumns?: boolean };

/** The title, with below it what has no column of its own at this width, the source and the skills. */
function JobTitle({ job, search, hasColumns }: TitleProps) {
  const t = useTranslations("jobs");
  const where = usePlace(job);
  const salary = useShortSalary(job.salary);
  return (
    <>
      <p className="text-row-title font-bold break-words">
        <OpenJobLink
          job={job.id}
          changes={{ page: search.page, job: job.id }}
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
      {salary && <p className={`text-meta ${hasColumns ? "xl:hidden" : ""}`}>{salary}</p>}
      <p className="text-meta text-mute">
        <SourceLinks
          job={job}
          link={({ source, url, rel }) => (
            <RowLink job={job.id} href={url} rel={rel} target="_blank" className={SOURCE_LINK}>
              {source}
              <span className="sr-only">
                : {job.title} ({t("newTab")})
              </span>
            </RowLink>
          )}
        />
      </p>
      <div className="mt-1.5 empty:hidden">
        <SkillChips skills={job.skills} isMatched={job.match !== null} max={CHIPS_PER_ROW} />
      </div>
    </>
  );
}

function Where({ job }: { job: JobRow }) {
  const t = useTranslations("jobs");
  return usePlace(job) || <span className="text-mute">{t("noPlace")}</span>;
}

function Salary({ job }: { job: JobRow }) {
  const t = useTranslations("jobs.salary");
  return useShortSalary(job.salary) ?? <span className="text-mute">{t("none")}</span>;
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
