import type { Deps } from "./create-core";
import { checkCode, claimUse } from "./invites/redeem";
import { removeHalfMadeUsers, settleSignUp } from "./users/purge";

/** All that someone without an account can do: join with an invite (ADR 0021). */
export const createVisitor = (deps: Deps) => ({
  checkCode: async (input: Parameters<typeof checkCode>[1]) => {
    // Someone whose sign-up crashed comes back here, to an invite and an email that look taken.
    await removeHalfMadeUsers(deps);
    return checkCode(deps, input);
  },
  /** Before the user is created, with the ID it will get. Follow it with `settle`, whatever happens. */
  claim: (input: Parameters<typeof claimUse>[1]) => claimUse(deps, input),
  settle: (userId: string) => settleSignUp(deps, userId),
});

export type Visitor = ReturnType<typeof createVisitor>;
