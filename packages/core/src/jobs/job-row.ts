import { source } from "@jobdash/db/schema/ingest";
import { company, job, jobSkill, posting } from "@jobdash/db/schema/jobs";
import { skill } from "@jobdash/db/schema/skills";
import { sql, type SQLWrapper } from "drizzle-orm";
import { z } from "zod";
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
  /** The other sources that list it now. They are credited too. */
  alsoOn: Attribution[];
  /** What it asks for, the heaviest first. Empty until the dictionary step has read it. */
  skills: JobSkill[];
};
export type JobSkill = { slug: string; label: { en: string; it: string } };
const NEW_FOR_MS = 24 * 60 * 60 * 1000;

/** The name of a board's company, by the source's key. */
const companyNameOf = (sourceKey: SQLWrapper) =>
  sql<string | null>`(select ${source.name} from ${source} where ${source.key} = ${sourceKey})`;

const otherPostings = sql<string>`(
  select json_group_array(json_object(
    'key', other.source_key,
    'company', ${companyNameOf(sql`other.source_key`)},
    'url', other.url) order by other.id)
  from ${posting} as other
  where other.job_id = ${job.id} and other.closed_at is null and other.id <> ${job.representativePostingId}
)`;
const otherPostingsSchema = z.array(
  z.object({ key: z.string(), company: z.string().nullable(), url: z.string() }),
);

const jobSkills = sql<string>`(
  select json_group_array(json_object('slug', ${skill.slug}, 'label', json_object(
    'en', ${skill.labelEn}, 'it', coalesce(${skill.labelIt}, ${skill.labelEn})))
    order by ${jobSkill.weight} desc, ${skill.labelEn} collate nocase)
  from ${jobSkill} inner join ${skill} on ${skill.id} = ${jobSkill.skillId}
  where ${jobSkill.jobId} = ${job.id}
)`;
const jobSkillsSchema = z.array(
  z.object({ slug: z.string(), label: z.object({ en: z.string(), it: z.string() }) }),
);

/** A job is backlog when its earliest posting is, whichever it is shown from (ADR 0025). */
const isBacklog = sql<number>`(
  select min(first.is_backlog) from ${posting} as first
  where first.job_id = ${job.id} and first.first_seen_at = ${job.firstSeenAt}
)`;

/** The columns behind a `JobRow`, for `select`. */
export const JOB_ROW = {
  id: job.id,
  title: job.title,
  company: company.name,
  workMode: job.workMode,
  location: posting.locationText,
  postedAt: job.postedAt,
  firstSeenAt: job.firstSeenAt,
  isBacklog,
  applyUrl: posting.applyUrl,
  url: posting.url,
  sourceKey: posting.sourceKey,
  sourceCompany: companyNameOf(posting.sourceKey),
  otherPostings,
  jobSkills,
};

type Stored = Omit<JobRow, "isNew" | "attribution" | "alsoOn" | "skills"> & {
  firstSeenAt: Date;
  isBacklog: number;
  url: string;
  sourceKey: string;
  sourceCompany: string | null;
  otherPostings: string;
  jobSkills: string;
};

export function toJobRow(stored: Stored, now: number): JobRow {
  const { firstSeenAt, isBacklog, url, sourceKey, sourceCompany, ...rest } = stored;
  const { otherPostings: others, jobSkills: skills, ...row } = rest;
  return {
    ...row,
    isNew: !isBacklog && now - firstSeenAt.getTime() < NEW_FOR_MS,
    attribution: attributionFor({ key: sourceKey, company: sourceCompany }, url),
    alsoOn: otherPostingsSchema
      .parse(JSON.parse(others))
      .map((other) => attributionFor(other, other.url)),
    skills: jobSkillsSchema.parse(JSON.parse(skills)),
  };
}
