import type { Db } from "@jobdash/db/client";
import { application } from "@jobdash/db/schema/application";
import { and, eq, exists, type SQLWrapper } from "drizzle-orm";

/** Whether a user saved this job or applied to it. They still see it once it has closed (ADR 0016). */
export const isTrackedBy = (db: Db, userId: string, jobId: SQLWrapper) =>
  exists(
    db
      .select({ id: application.id })
      .from(application)
      .where(and(eq(application.userId, userId), eq(application.jobId, jobId))),
  );
