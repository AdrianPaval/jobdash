import type { Deps } from "./create-core";
import type { CvLanguage } from "./cv/content";
import { checkCode, claimUse } from "./invites/redeem";
import { seedSandbox } from "./sandbox/seed";
import { removeHalfMadeUsers, settleSignUp } from "./users/purge";

/** Joining with an invite, before there is a session (ADR 0021), and what a new guest starts with (ADR 0023). */
export const createVisitor = (deps: Deps) => ({
  checkCode: async (input: Parameters<typeof checkCode>[1]) => {
    // Someone whose sign-up crashed comes back here, to an invite and an email that look taken.
    await removeHalfMadeUsers(deps);
    return checkCode(deps, input);
  },
  /** Before the user is created, with the ID it will get. Follow it with `settle`, whatever happens. */
  claim: (input: Parameters<typeof claimUse>[1]) => claimUse(deps, input),
  settle: (userId: string) => settleSignUp(deps, userId),
  /** Gives a new guest the demo data, with the CV in their language active. To anyone else it does nothing. */
  seedSandbox: (userId: string, lang: CvLanguage) => seedSandbox(deps, userId, { lang }),
});

export type Visitor = ReturnType<typeof createVisitor>;
