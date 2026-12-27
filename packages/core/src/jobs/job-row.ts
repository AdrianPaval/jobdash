import { company, job, posting } from "@jobdash/db/schema/jobs";
import { attributionFor, type Attribution } from "./attribution";

export type JobRow = {
  id: number;
  title: string;
  company: string;
  workMode: "remote" | "hybrid" | "onsite" | "unknown";
  /** Where, in the source's own words. */
  location: string | null;
  postedAt: Date;
  /** First seen in the last day. What a source already had when we first read it isn't new. */
  isNew: boolean;
  applyUrl: string;
  /** Which source to name, and its page about this job (ADR 0016). */
  attribution: Attribution;
};
const NEW_FOR_MS = 24 * 60 * 60 * 1000;

/** The columns behind a `JobRow`, for `select`. */
export const JOB_ROW = {
  id: job.id,
  title: job.title,
  company: company.name,
  workMode: job.workMode,
  location: posting.locationText,
  postedAt: job.postedAt,
  firstSeenAt: job.firstSeenAt,
  isBacklog: posting.isBacklog,
  applyUrl: posting.applyUrl,
  url: posting.url,
  sourceKey: posting.sourceKey,
};

type Stored = Omit<JobRow, "isNew" | "attribution"> & {
  firstSeenAt: Date;
  isBacklog: boolean;
  url: string;
  sourceKey: string;
};

export const toJobRow = (
  { firstSeenAt, isBacklog, url, sourceKey, ...row }: Stored,
  now: number,
): JobRow => ({
  ...row,
  isNew: !isBacklog && now - firstSeenAt.getTime() < NEW_FOR_MS,
  attribution: attributionFor(sourceKey, url),
});
