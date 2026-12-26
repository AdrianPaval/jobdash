import type { Actor } from "./access/index";
import type { Deps } from "./create-core";

/**
 * What a signed-in user can do, one facade per feature. Every method checks `can(actor.role, …)`
 * and adds `actor.userId` to every query on user-owned data. The first one arrives with issue 1.2.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- the first facade uses both
export function createFacades(deps: Deps, actor: Actor) {
  return {};
}

export type UserFacades = ReturnType<typeof createFacades>;
