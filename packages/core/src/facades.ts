import type { Actor } from "./access/index";
import { createAccount } from "./account/index";
import { createAiAdmin } from "./ai/index";
import { createApplications } from "./applications/index";
import type { Deps } from "./create-core";
import { createCv } from "./cv/index";
import { readActiveProfile, type CvProfile } from "./cv/profile";
import { createInsights } from "./insights/index";
import { createInvites } from "./invites/index";
import { createJobs } from "./jobs/index";
import { createSandbox } from "./sandbox/index";
import { createScoring } from "./scoring/market-fit";
import { createSkills } from "./skills/index";
import { createSources } from "./sources/index";
import { createSourceAdmin } from "./sources/manage";
import { createUsers } from "./users/index";

/**
 * What a signed-in user can do, one facade per feature. Every method checks `can(actor.role, …)`
 * and adds `actor.userId` to every query on user-owned data.
 */
export function createFacades(deps: Deps, actor: Actor) {
  let profile: Promise<CvProfile | null> | undefined;
  /** Read only when something is matched, and once. */
  const activeProfile = () => (profile ??= readActiveProfile(deps.db, actor.userId));
  return {
    account: createAccount(deps, actor),
    /** The owner's pages. To anyone else, each method answers "not found". */
    admin: {
      ai: createAiAdmin(deps, actor),
      invites: createInvites(deps, actor),
      sources: createSourceAdmin(deps, actor),
      users: createUsers(deps, actor),
    },
    applications: createApplications(deps, actor, activeProfile),
    cv: createCv(deps, actor),
    insights: createInsights(deps, actor, activeProfile),
    jobs: createJobs(deps, actor, activeProfile),
    sandbox: createSandbox(deps, actor),
    scoring: createScoring(deps, actor),
    skills: createSkills(deps, actor),
    sources: createSources(deps, actor),
  };
}

export type UserFacades = ReturnType<typeof createFacades>;
