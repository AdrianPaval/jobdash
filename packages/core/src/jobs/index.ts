import type { Actor } from "../access/index";
import type { Deps } from "../create-core";
import type { CvProfile } from "../cv/profile";
import { jobDetail } from "./detail";
import { searchJobs, type JobSearch } from "./search";

export type { JobDetail } from "./detail";
export type { JobRow, JobSalary, JobSkill } from "./job-row";
export type { JobList, JobSearch, JobSort } from "./search";

export const createJobs = (
  deps: Deps,
  actor: Actor,
  /** The CV that jobs are matched against. */
  activeProfile: () => Promise<CvProfile | null>,
) => ({
  /** One page of the open jobs that a search finds. Empty after the last page. */
  search: (search: JobSearch) => searchJobs(deps, actor, activeProfile, search),
  /** One open job, to read. */
  detail: (input: { id: number }) => jobDetail(deps, actor, activeProfile, input),
});
