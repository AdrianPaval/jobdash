import type { Db } from "@jobdash/db/client";
import { application, applicationEvent } from "@jobdash/db/schema/application";
import { asc, eq } from "drizzle-orm";
import { jobRowsOf } from "../jobs/by-id";

/**
 * The user's applications, for the data export. The jobs are written out, not pointed at. `copyNumbers`
 * says which of the exported copies of CVs each one was sent with.
 */
export async function exportApplications(
  db: Db,
  userId: string,
  copyNumbers: ReadonlyMap<string, number>,
) {
  const isMine = eq(application.userId, userId);
  const [rows, jobs, events] = await db.batch([
    db
      .select()
      .from(application)
      .where(isMine)
      .orderBy(asc(application.sortOrder), asc(application.createdAt), asc(application.id)),
    jobRowsOf(db, db.select({ jobId: application.jobId }).from(application).where(isMine)),
    db
      .select()
      .from(applicationEvent)
      .where(eq(applicationEvent.userId, userId))
      .orderBy(asc(applicationEvent.createdAt), asc(applicationEvent.id)),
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
      history: events.flatMap(({ applicationId, status, happenedOn, createdAt }) =>
        applicationId === row.id ? [{ status, on: happenedOn, recordedAt: createdAt }] : [],
      ),
      /** The `number` of one of the `sentCvs`. */
      cvSent: copyNumbers.get(row.cvSnapshotId ?? "") ?? null,
      cvRecordedAt: row.cvRecordedAt,
      notes: row.notes,
      nextStep: row.nextStepOn && { on: row.nextStepOn, label: row.nextStepLabel },
      placeInApplyNext: row.sortOrder,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  });
}
