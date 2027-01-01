import { can, type Actor } from "../access/index";
import type { Scope } from "../account/scope";
import type { Deps } from "../create-core";
import { readProfile } from "../cv/profile";
import { readMarket, type MarketInsights, type MarketRole } from "../insights/index";
import { fail, ok, type Result } from "../result";
import type { Fit } from "./fit";

/** How a CV fits the market of its target role, or why there is no figure. */
export type MarketFit =
  | { status: "no_role" }
  /** No day has complete numbers yet. */
  | { status: "no_day" }
  | ({ status: "insufficient"; role: MarketRole } & Pick<MarketInsights, "minimum" | "enoughIn">)
  | ({ status: "ok"; role: MarketRole; fit: Fit } & Pick<
      MarketInsights,
      "asOf" | "since" | "skills" | "isRequiredKnown"
    >);

export const createScoring = ({ db }: Deps, actor: Actor) => ({
  /** Worked out on request and stored nowhere, so it always follows the CV as it is saved. */
  marketFit: async ({
    cvId,
    scope,
  }: {
    cvId: string;
    scope: Scope;
  }): Promise<Result<MarketFit, "not_found">> => {
    if (!can(actor.role, "cv:manage") || !can(actor.role, "insight:read")) return fail("not_found");
    const cv = await readProfile(db, actor.userId, cvId);
    if (!cv) return fail("not_found");
    if (cv.targetRoleId === null) return ok({ status: "no_role" });
    const market = await readMarket(db, { roleId: cv.targetRoleId, scope, cv });
    if (!market) return ok({ status: "no_day" });
    const { role, fit, minimum, enoughIn, asOf, since, skills, isRequiredKnown } = market;
    // The role has left the list since it was picked.
    if (!role) return ok({ status: "no_role" });
    if (!fit) return ok({ status: "insufficient", role, minimum, enoughIn });
    return ok({ status: "ok", role, fit, asOf, since, skills, isRequiredKnown });
  },
});
