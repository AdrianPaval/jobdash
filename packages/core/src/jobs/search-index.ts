import type { Db } from "@jobdash/db/client";
import { jobFts, matchesWords } from "@jobdash/db/schema/job-fts";
import { company, job } from "@jobdash/db/schema/jobs";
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

const addJobs = (db: Db, isWanted: SQL) =>
  db.insert(jobFts).select(
    db
      .select({
        rowid: job.id,
        title: job.title,
        company: company.name,
        roleLabels: sql<string>`''`.as("role_labels"),
        skillLabels: sql<string>`''`.as("skill_labels"),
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
          ),
        ),
    ),
  ),
  addJobs(db, notInArray(job.id, db.select({ id: jobFts.rowid }).from(jobFts))),
];
