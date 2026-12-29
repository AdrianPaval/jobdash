import type { Actor } from "./access/index";
import { createAccount } from "./account/index";
import type { Deps } from "./create-core";
import { createCv } from "./cv/index";
import { createJobs } from "./jobs/index";
import { createSkills } from "./skills/index";
import { createSources } from "./sources/index";

/**
 * What a signed-in user can do, one facade per feature. Every method checks `can(actor.role, …)`
 * and adds `actor.userId` to every query on user-owned data.
 */
export function createFacades(deps: Deps, actor: Actor) {
  return {
    account: createAccount(deps, actor),
    cv: createCv(deps, actor),
    jobs: createJobs(deps, actor),
    skills: createSkills(deps, actor),
    sources: createSources(deps, actor),
  };
}

export type UserFacades = ReturnType<typeof createFacades>;
