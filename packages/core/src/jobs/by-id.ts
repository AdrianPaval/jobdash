import type { Db } from "@jobdash/db/client";
import { company, job, posting } from "@jobdash/db/schema/jobs";
import { and, eq, exists, inArray, isNull, type SQLWrapper } from "drizzle-orm";
import { JOB_ROW } from "./job-row";

/** The rows behind some jobs, closed ones too. `jobIds` is a subquery. */
export const jobRowsOf = (db: Db, jobIds: SQLWrapper) =>
  db
    .select({ row: JOB_ROW, closedAt: job.closedAt })
    .from(job)
    .innerJoin(company, eq(company.id, job.companyId))
    .innerJoin(posting, eq(posting.id, job.representativePostingId))
    .where(inArray(job.id, jobIds));

export const jobExists = (db: Db, jobId: SQLWrapper | number) =>
  exists(db.select({ id: job.id }).from(job).where(eq(job.id, jobId)));

export const jobIsOpen = (db: Db, jobId: SQLWrapper | number) =>
  exists(
    db
      .select({ id: job.id })
      .from(job)
      .where(and(eq(job.id, jobId), isNull(job.closedAt))),
  );
