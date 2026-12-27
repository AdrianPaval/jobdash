import type { JobSearch } from "../jobs/index";
import { makeActor } from "./factories";
import type { TestCore } from "./test-core";

/** Every open job, wherever it is, newest first. */
export const EVERY_JOB: JobSearch = {
  query: "",
  remote: false,
  italy: false,
  sort: "posted",
  direction: "desc",
  page: 1,
};

/** Every job that a search finds, page after page. */
export async function listAllJobs(world: TestCore, search: Partial<JobSearch> = {}) {
  const { jobs } = world.core.as(await makeActor(world));
  const pages = [];
  for (let page = 1; ; page++) {
    const list = await jobs.search({ ...EVERY_JOB, ...search, page });
    if (!list.ok) throw new Error(list.error.code);
    pages.push(list.value.jobs);
    if (page >= list.value.pages) return pages.flat();
  }
}
