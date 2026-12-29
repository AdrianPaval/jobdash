import type { Db } from "@jobdash/db/client";
import { application } from "@jobdash/db/schema/application";
import { and, eq, exists, type SQL } from "drizzle-orm";
import { insertIf } from "../insert-capped";

/** A job to save: one from the catalog, or an external one. */
type NewSavedJob = { id: string } & (
  { jobId: number } | { external: { title: string; company: string } }
);

export const hasApplications = (db: Db, userId: string) =>
  exists(db.select({ id: application.id }).from(application).where(eq(application.userId, userId)));

/** For `core/sandbox`'s batch: the first jobs of a list that is empty, in this order. */
export const insertSavedJobs = (
  db: Db,
  {
    userId,
    jobs,
    condition,
    now,
  }: { userId: string; jobs: NewSavedJob[]; condition: SQL; now: Date },
) =>
  jobs.map((one, index) =>
    insertIf(
      db,
      application,
      {
        id: one.id,
        userId,
        ...("jobId" in one
          ? { jobId: one.jobId }
          : { externalTitle: one.external.title, externalCompany: one.external.company }),
        status: "saved",
        sortOrder: index + 1,
        createdAt: now,
        updatedAt: now,
      },
      condition,
    ),
  );

export const deleteApplicationsOf = (db: Db, userId: string, condition: SQL) =>
  db.delete(application).where(and(eq(application.userId, userId), condition));
