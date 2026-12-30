import type { Db } from "@jobdash/db/client";
import { application } from "@jobdash/db/schema/application";
import { asc, eq } from "drizzle-orm";
import { jobRowsOf } from "../jobs/by-id";

/** The user's applications, for the data export. The jobs are written out, not pointed at. */
export async function exportApplications(db: Db, userId: string) {
  const isMine = eq(application.userId, userId);
  const [rows, jobs] = await db.batch([
    db
      .select()
      .from(application)
      .where(isMine)
      .orderBy(asc(application.sortOrder), asc(application.createdAt), asc(application.id)),
    jobRowsOf(db, db.select({ jobId: application.jobId }).from(application).where(isMine)),
  ]);
  const jobOf = new Map(jobs.map(({ row }) => [row.id, row]));
  return rows.map((row) => {
    const job = jobOf.get(row.jobId ?? 0);
    return {
      title: job?.title ?? row.externalTitle,
      company: job?.company ?? row.externalCompany,
      url: job?.applyUrl ?? row.externalUrl,
      /** Whether the user described the job, instead of saving one of ours. */
      isExternal: row.jobId === null,
      closedOn: row.externalClosedOn,
      status: row.status,
      statusSince: row.statusSince,
      notes: row.notes,
      nextStep: row.nextStepOn && { on: row.nextStepOn, label: row.nextStepLabel },
      placeInApplyNext: row.sortOrder,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  });
}
