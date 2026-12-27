import { makeActor } from "./factories";
import type { TestCore } from "./test-core";

/** Every open job a user sees, page after page. */
export async function listAllJobs(world: TestCore) {
  const { jobs } = world.core.as(await makeActor(world));
  const pages = [];
  for (let page = 1; ; page++) {
    const list = await jobs.list({ page });
    if (!list.ok) throw new Error(list.error.code);
    pages.push(list.value.jobs);
    if (page >= list.value.pages) return pages.flat();
  }
}
