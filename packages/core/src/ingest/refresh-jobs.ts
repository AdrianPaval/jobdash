import type { Db } from "@jobdash/db/client";
import { job, posting } from "@jobdash/db/schema/jobs";
import { inArray, sql, type SQL } from "drizzle-orm";
import { indexJobs } from "../jobs/search-index";
import { isBoardSql } from "./board-key";

const ofThisJob = sql`from ${posting} where ${posting.jobId} = ${job.id}`;
const hasOpenPosting = sql`exists (select 1 ${ofThisJob} and ${posting.closedAt} is null)`;

/**
 * The posting a job is shown from (ADR 0016). An open one first, because a closed one's links lead
 * nowhere. Then the employer's own, whatever the others say (ADR 0019). Then a full description, a
 * salary, and the one we have known the longest.
 */
const representative = sql`(select ${posting.id} ${ofThisJob} order by
  ${posting.closedAt} is not null,
  ${isBoardSql(posting.sourceKey)} desc,
  ${posting.hasFullDescription} desc,
  coalesce(${posting.salaryMin}, ${posting.salaryMax}, ${posting.salaryText}) is null,
  ${posting.firstSeenAt}, ${posting.id} limit 1)`;

const shown = (column: SQL) =>
  sql`(select ${column} from ${posting} where ${posting.id} = ${job.representativePostingId})`;

/** Whether a posting that counts is so: the open ones, or all of them once the job has closed. */
const hasPostingThatIs = (condition: SQL) => sql`exists (select 1 ${ofThisJob}
  and (${posting.closedAt} is null or ${job.closedAt} is not null) and (${condition}))`;

const isRemote = sql`${posting.workMode} = 'remote'`;
/** In Italy, or remote and open to people there. Null countries aren't known, which isn't enough. */
const isOpenToItaly = sql`${posting.country} = 'IT' or (${isRemote} and (
  ${posting.eligibleCountries} = '[]'
  or exists (select 1 from json_each(${posting.eligibleCountries}) where value = 'IT')))`;

/**
 * An open job whose text isn't the one its skills were read from has to be read again. A closed one
 * keeps the skills it has (ADR 0017).
 */
const skillsStatus = sql`case
  when ${job.closedAt} is null and ${job.skillsContentHash} is not ${shown(sql`${posting.contentHash}`)}
  then 'pending' else ${job.skillsStatus} end`;

/**
 * Statements that work out everything a job takes from its postings, and index it again. They belong
 * in the batch that changes the postings. `jobIds` is a subquery.
 */
export const refreshJobs = (db: Db, jobIds: SQL, now: Date) => [
  db
    .update(job)
    .set({
      representativePostingId: representative,
      closedAt: sql`case when ${hasOpenPosting} then null else (select max(${posting.closedAt}) ${ofThisJob}) end`,
      firstSeenAt: sql`(select min(${posting.firstSeenAt}) ${ofThisJob})`,
      lastSeenAt: sql`(select max(${posting.lastSeenAt}) ${ofThisJob})`,
      postedAt: sql`coalesce((select min(${posting.postedAt}) ${ofThisJob}), ${job.postedAt})`,
      updatedAt: now,
    })
    .where(inArray(job.id, jobIds)),
  // Apart, because these read what the first one has set.
  db
    .update(job)
    .set({
      title: shown(sql`${posting.title}`),
      companyId: shown(sql`${posting.companyId}`),
      workMode: shown(sql`${posting.workMode}`),
      isRemote: hasPostingThatIs(isRemote),
      italyEligible: hasPostingThatIs(isOpenToItaly),
      skillsStatus,
    })
    .where(inArray(job.id, jobIds)),
  ...indexJobs(db, jobIds),
];
