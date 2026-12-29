import type { Db } from "@jobdash/db/client";
import type { Actor } from "./access/index";
import type { Clock } from "./clock";
import { createFacades } from "./facades";
import { checkHealth } from "./health/index";
import type { Ids } from "./ids";
import { createIngest } from "./ingest/index";
import { expireGuests } from "./users/guest-expiry";
import { createVisitor } from "./visitor";

export type Deps = { db: Db; files: R2Bucket; clock: Clock; ids: Ids };

/** Build one per request (web) or per Workflow step (ingest). */
export function createCore(deps: Deps) {
  return {
    /** Everything a user does. There is no way in without a verified session. */
    as: (actor: Actor) => createFacades(deps, actor),
    /** For sign-up, whose visitors have no session yet. */
    visitor: () => createVisitor(deps),
    /** For the ingest Worker, scripts and `/api/health`, which have no user. */
    system: () => ({
      health: () => checkHealth(deps),
      ingest: createIngest(deps),
      users: { expireGuests: () => expireGuests(deps) },
    }),
  };
}

export type Core = ReturnType<typeof createCore>;
