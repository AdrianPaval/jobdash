import type { JobList } from "@jobdash/core";

/** Why no job has a match, and the page that changes it. */
export type NoCv = { why: "none" | "inactive" | "empty"; href: string };

/** Null when there is a CV to match with. `cvCount` is how many CVs the user has, active or not. */
export function whyNoMatch(cv: JobList["cv"], cvCount: number): NoCv | null {
  if (cv) return cv.skillCount > 0 ? null : { why: "empty", href: `/cvs/${cv.id}` };
  return cvCount > 0 ? { why: "inactive", href: "/cvs" } : { why: "none", href: "/cvs?new=1" };
}
