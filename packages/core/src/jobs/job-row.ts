import { source } from "@jobdash/db/schema/ingest";
import { company, job, jobSkill, posting } from "@jobdash/db/schema/jobs";
import { skill } from "@jobdash/db/schema/skills";
import { sql, type SQLWrapper } from "drizzle-orm";
import { z } from "zod";
import type { CvProfile } from "../cv/profile";
import { matchOf, type Match } from "../scoring/match";
import type { Range, Salary } from "../ingest/salary/annual";
import { attributionFor, type Attribution } from "./attribution";

/** What a job pays. Which of these is known depends on its source. */
export type JobSalary = {
  /** As it was stated. One end is null when only the other was given. */
  stated: Salary | null;
  /** In euros a year, before tax. */
  annualEuro: Range | null;
  /** The source's words for an amount whose currency or period it doesn't give. */
  words: string | null;
  /** Whether we read it in the description, so that it may be worth a check. */
  isFromText: boolean;
};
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
  /** Null when the posting says nothing of it. */
  salary: JobSalary | null;
  applyUrl: string;
  /** Which source to name, and its page about this job (ADR 0016). */
  attribution: Attribution;
  /** The other sources that list it now. They are credited too. */
  alsoOn: Attribution[];
  /** What it asks for, the heaviest first. Empty until the dictionary step has read it. */
  skills: JobSkill[];
  /** Null without an active CV that has skills. */
  match: Match | null;
};
export type JobSkill = { slug: string; label: { en: string; it: string }; isOnCv: boolean };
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
  select json_group_array(json_object('id', ${skill.id}, 'weight', ${jobSkill.weight},
    'slug', ${skill.slug}, 'label', json_object(
    'en', ${skill.labelEn}, 'it', coalesce(${skill.labelIt}, ${skill.labelEn})))
    order by ${jobSkill.weight} desc, ${skill.labelEn} collate nocase)
  from ${jobSkill} inner join ${skill} on ${skill.id} = ${jobSkill.skillId}
  where ${jobSkill.jobId} = ${job.id}
)`;
const jobSkillsSchema = z.array(
  z.object({
    id: z.number(),
    weight: z.number(),
    slug: z.string(),
    label: z.object({ en: z.string(), it: z.string() }),
  }),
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
  salaryMin: posting.salaryMin,
  salaryMax: posting.salaryMax,
  salaryCurrency: posting.salaryCurrency,
  salaryPeriod: posting.salaryPeriod,
  salaryText: posting.salaryText,
  salaryOrigin: posting.salaryOrigin,
  salaryAnnualEurMin: posting.salaryAnnualEurMin,
  salaryAnnualEurMax: posting.salaryAnnualEurMax,
  applyUrl: posting.applyUrl,
  url: posting.url,
  sourceKey: posting.sourceKey,
  sourceCompany: companyNameOf(posting.sourceKey),
  otherPostings,
  jobSkills,
  skillsStatus: job.skillsStatus,
  skillCount: job.skillCount,
  skillWeightTotal: job.skillWeightTotal,
};

type Paid = Pick<
  typeof posting.$inferSelect,
  | "salaryMin"
  | "salaryMax"
  | "salaryCurrency"
  | "salaryPeriod"
  | "salaryText"
  | "salaryOrigin"
  | "salaryAnnualEurMin"
  | "salaryAnnualEurMax"
>;

/** Anything else, such as "US$", can't be formatted as money. */
const CODE = /^[A-Z]{3}$/i;

function salaryOf(paid: Paid): JobSalary | null {
  const { salaryMin: min, salaryMax: max, salaryCurrency: currency, salaryPeriod: period } = paid;
  const { salaryText: words, salaryAnnualEurMin, salaryAnnualEurMax } = paid;
  const isStated = (min !== null || max !== null) && CODE.test(currency ?? "") && period !== null;
  if (!isStated && !words) return null;
  const hasAnnual = salaryAnnualEurMin !== null || salaryAnnualEurMax !== null;
  return {
    stated: isStated && currency ? { min, max, currency, period } : null,
    annualEuro: hasAnnual ? { min: salaryAnnualEurMin, max: salaryAnnualEurMax } : null,
    words,
    isFromText: paid.salaryOrigin === "text",
  };
}

type Stored = Omit<JobRow, "isNew" | "salary" | "attribution" | "alsoOn" | "skills" | "match"> &
  Paid & {
    firstSeenAt: Date;
    isBacklog: number;
    url: string;
    sourceKey: string;
    sourceCompany: string | null;
    otherPostings: string;
    jobSkills: string;
  } & Parameters<typeof matchOf>[0];

/** `profile` is the CV to match it against. */
export function toJobRow(stored: Stored, now: number, profile: CvProfile | null): JobRow {
  const { firstSeenAt, isBacklog, url, sourceKey, sourceCompany, ...rest } = stored;
  const { otherPostings: others, jobSkills: stringified, ...stats } = rest;
  const { skillsStatus, skillCount, skillWeightTotal, ...facts } = stats;
  const { salaryMin, salaryMax, salaryCurrency, salaryPeriod, salaryText, ...unpaid } = facts;
  const { salaryOrigin, salaryAnnualEurMin, salaryAnnualEurMax, ...row } = unpaid;
  const onCv = new Set(profile?.skills.map(({ skillId }) => skillId));
  const skills = jobSkillsSchema
    .parse(JSON.parse(stringified))
    .map((one) => ({ ...one, isOnCv: onCv.has(one.id) }));
  return {
    ...row,
    salary: salaryOf({
      ...{ salaryMin, salaryMax, salaryCurrency, salaryPeriod, salaryText },
      ...{ salaryOrigin, salaryAnnualEurMin, salaryAnnualEurMax },
    }),
    isNew: !isBacklog && now - firstSeenAt.getTime() < NEW_FOR_MS,
    attribution: attributionFor({ key: sourceKey, company: sourceCompany }, url),
    alsoOn: otherPostingsSchema
      .parse(JSON.parse(others))
      .map((other) => attributionFor(other, other.url)),
    skills: skills.map(({ slug, label, isOnCv }) => ({ slug, label, isOnCv })),
    match: onCv.size > 0 ? matchOf({ skillsStatus, skillCount, skillWeightTotal }, skills) : null,
  };
}
