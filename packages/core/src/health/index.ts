import type { Db } from "@jobdash/db/client";
import { ingestRun } from "@jobdash/db/schema";

export type Health = { database: "ok" };

/** Reads a migrated table, so it throws when the database is missing or not migrated. */
export async function checkHealth(db: Db): Promise<Health> {
  await db.select({ id: ingestRun.id }).from(ingestRun).limit(1);
  return { database: "ok" };
}
