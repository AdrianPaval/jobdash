import type { Db } from "@jobdash/db/client";
import { posting } from "@jobdash/db/schema/jobs";
import { count, isNull } from "drizzle-orm";
import { atsOf, KNOWN_ATS } from "../jobs/attribution";

/** Boards under the ATS that hosts them, both in the order of their names. */
export const byAts = <T extends { key: string; name: string }>(boards: T[]) =>
  KNOWN_ATS.map((ats) => ({
    ...ats,
    boards: boards
      .filter(({ key }) => atsOf(key) === ats.key)
      .sort((a, b) => a.name.localeCompare(b.name, "en")),
  })).filter(({ boards: hosted }) => hosted.length > 0);

/** How many of each source's postings are open. */
export const openPostings = (db: Db) =>
  db
    .select({ key: posting.sourceKey, jobs: count() })
    .from(posting)
    .where(isNull(posting.closedAt))
    .groupBy(posting.sourceKey);
