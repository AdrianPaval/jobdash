import type { Actor } from "./access/index";
import type { Deps } from "./create-core";
import { createJobs } from "./jobs/index";

/**
 * What a signed-in user can do, one facade per feature. Every method checks `can(actor.role, …)`
 * and adds `actor.userId` to every query on user-owned data.
 */
export function createFacades(deps: Deps, actor: Actor) {
  return { jobs: createJobs(deps, actor) };
}

export type UserFacades = ReturnType<typeof createFacades>;
