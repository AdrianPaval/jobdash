import { ingestRun } from "@jobdash/db/schema/ingest";
import type { Deps } from "../create-core";

export type Health = { database: "ok"; files: "ok" };

/** Reads a migrated table and the file store once, so it throws when either is missing. */
export async function checkHealth({ db, files }: Deps): Promise<Health> {
  await Promise.all([
    db.select({ id: ingestRun.id }).from(ingestRun).limit(1),
    files.head("health-check"),
  ]);
  return { database: "ok", files: "ok" };
}
