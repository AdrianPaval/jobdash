import type { Actor } from "../access/index";
import type { Deps } from "../create-core";
import { jobDetail } from "./detail";
import { searchJobs, type JobSearch } from "./search";

export type { JobDetail } from "./detail";
export type { JobRow, JobSkill } from "./job-row";
export type { JobList, JobSearch } from "./search";

export const createJobs = (deps: Deps, actor: Actor) => ({
  /** One page of the open jobs that a search finds. Empty after the last page. */
  search: (search: JobSearch) => searchJobs(deps, actor, search),
  /** One open job, to read. */
  detail: (input: { id: number }) => jobDetail(deps, actor, input),
});
