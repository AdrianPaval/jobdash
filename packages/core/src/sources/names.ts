import type { Db } from "@jobdash/db/client";
import { source } from "@jobdash/db/schema/ingest";
import { sourceName } from "../jobs/attribution";

/** What each source is called, by its key. One that is no longer stored has the name its key gives. */
export async function readSourceNames(db: Db) {
  const stored = await db.select({ key: source.key, company: source.name }).from(source);
  const companies = new Map(stored.map(({ key, company }) => [key, company]));
  return (key: string) => sourceName({ key, company: companies.get(key) ?? null });
}
