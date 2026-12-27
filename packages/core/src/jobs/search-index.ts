import type { Db } from "@jobdash/db/client";
import { jobFts, matchesWords } from "@jobdash/db/schema/job-fts";
import { company, job, jobSkill } from "@jobdash/db/schema/jobs";
import { role, skill, skillAlias } from "@jobdash/db/schema/skills";
import { and, eq, inArray, isNull, notExists, notInArray, sql, type SQL } from "drizzle-orm";

/** More words than anyone types. */
const MAX_WORDS = 12;

/** The words of a query, split as the index splits a title. "C#" and "C++" are words too. */
const wordsOf = (query: string) =>
  (query.match(/[\p{L}\p{N}\p{M}+#]+/gu) ?? [])
    .filter((word) => /[\p{L}\p{N}]/u.test(word))
    .slice(0, MAX_WORDS);

/** The jobs that have every word of the query. No condition when it has no words. */
export function matchesQuery(db: Db, query: string): SQL | undefined {
  const words = wordsOf(query);
  if (words.length === 0) return undefined;
  return inArray(job.id, db.select({ id: jobFts.rowid }).from(jobFts).where(matchesWords(words)));
}

/** The role's name in both languages. */
const roleLabels = sql<string>`coalesce((
  select ${role.labelEn} || ' ' || coalesce(${role.labelIt}, '') from ${role} where ${role.id} = ${job.roleId}
), '')`;

/**
 * Every name of every skill, so that "k8s" finds Kubernetes. A name such as "Node.js" goes in whole too:
 * the index would only know "node" and "js", and people type "nodejs". In a fixed order, because the
 * repair compares it.
 */
const skillLabels = sql<string>`coalesce((
  select group_concat(name, ' ') from (
    select ${skill.labelEn} as name from ${skill}
      inner join ${jobSkill} on ${jobSkill.skillId} = ${skill.id} where ${jobSkill.jobId} = ${job.id}
    union select ${skill.labelIt} from ${skill}
      inner join ${jobSkill} on ${jobSkill.skillId} = ${skill.id} where ${jobSkill.jobId} = ${job.id}
    union select ${skillAlias.alias} from ${skillAlias}
      inner join ${jobSkill} on ${jobSkill.skillId} = ${skillAlias.skillId} where ${jobSkill.jobId} = ${job.id}
    union select ${skillAlias.matchKey} from ${skillAlias}
      inner join ${jobSkill} on ${jobSkill.skillId} = ${skillAlias.skillId}
      where ${jobSkill.jobId} = ${job.id} and instr(${skillAlias.alias}, ' ') = 0
    order by name)
), '')`;

const addJobs = (db: Db, isWanted: SQL) =>
  db.insert(jobFts).select(
    db
      .select({
        rowid: job.id,
        title: job.title,
        company: company.name,
        roleLabels: roleLabels.as("role_labels"),
        skillLabels: skillLabels.as("skill_labels"),
      })
      .from(job)
      .innerJoin(company, eq(company.id, job.companyId))
      .where(and(isNull(job.closedAt), isWanted)),
  );

/** Statements that index these jobs again, for the batch that changes them. `jobIds` is a subquery. */
export const indexJobs = (db: Db, jobIds: SQL) => [
  db.delete(jobFts).where(inArray(jobFts.rowid, jobIds)),
  addJobs(db, inArray(job.id, jobIds)),
];

/** Statements that put right whatever the index has wrong, such as jobs stored while it wasn't there. */
export const repairIndex = (db: Db) => [
  db.delete(jobFts).where(
    notExists(
      db
        .select({ id: job.id })
        .from(job)
        .innerJoin(company, eq(company.id, job.companyId))
        .where(
          and(
            eq(job.id, jobFts.rowid),
            isNull(job.closedAt),
            eq(job.title, jobFts.title),
            eq(company.name, jobFts.company),
            eq(roleLabels, jobFts.roleLabels),
            eq(skillLabels, jobFts.skillLabels),
          ),
        ),
    ),
  ),
  addJobs(db, notInArray(job.id, db.select({ id: jobFts.rowid }).from(jobFts))),
];
