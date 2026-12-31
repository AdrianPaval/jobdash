import type { Db } from "@jobdash/db/client";
import { application } from "@jobdash/db/schema/application";
import { inArray, type SQL, type SQLWrapper } from "drizzle-orm";

/** What is left of a job, as expressions that read it by its id. */
type Copied = { title: SQL; company: SQL; url: SQL; closedOn: SQL };

/**
 * For the batch that deletes jobs, before it does: whoever saved one keeps it as an external job, in its
 * place (ADR 0029). `jobIds` is a subquery.
 */
export function keepAsExternal(
  db: Db,
  jobIds: SQLWrapper,
  copy: (jobId: SQLWrapper) => Copied,
  now: Date,
) {
  const { title, company, url, closedOn } = copy(application.jobId);
  return db
    .update(application)
    .set({
      jobId: null,
      externalTitle: title,
      externalCompany: company,
      externalUrl: url,
      externalClosedOn: closedOn,
      updatedAt: now,
    })
    .where(inArray(application.jobId, jobIds));
}
