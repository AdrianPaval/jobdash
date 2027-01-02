import { can, type Actor } from "../access/index";
import type { Deps } from "../create-core";
import type { CvLanguage } from "../cv/content";
import { fail, ok, type Result } from "../result";
import { dismissWelcome, readSandboxState, takeReset } from "../users/sandbox-state";
import { readIsEmpty, seedSandbox } from "./seed";

export type SandboxStatus = {
  /** From when on it may be deleted, unless the guest comes back. */
  deletesOn: Date;
  /** Whether the demo data ever arrived. */
  isSeeded: boolean;
  /** Whether there is neither a CV nor a saved job. */
  isEmpty: boolean;
  isWelcomeOpen: boolean;
};

/** A guest's demo data (ADR 0023). To everyone else, each method answers "not found". */
export const createSandbox = (deps: Deps, { role, userId }: Actor) => {
  const { db, clock } = deps;
  /** Asked anew each time: the owner may have made them a member since they signed in. */
  const readState = async () =>
    can(role, "sandbox:reset") ? await readSandboxState(db, userId) : null;
  return {
    status: async (): Promise<Result<SandboxStatus, "not_found">> => {
      const state = await readState();
      if (!state) return fail("not_found");
      const { deletesOn, isSeeded, isWelcomeDismissed } = state;
      const isEmpty = await readIsEmpty(deps, userId);
      return ok({ deletesOn, isSeeded, isEmpty, isWelcomeOpen: isSeeded && !isWelcomeDismissed });
    },
    /** Makes up for a seed that failed. It never replaces anything. The CV in `lang` is active. */
    load: async ({
      lang,
    }: {
      lang: CvLanguage;
    }): Promise<Result<void, "not_found" | "not_empty">> => {
      if (!(await readState())) return fail("not_found");
      return (await seedSandbox(deps, userId, { lang })) ? ok(undefined) : fail("not_empty");
    },
    /** Puts the persona in place of all the guest's CVs and saved jobs. One that fails counts too. */
    reset: async ({
      lang,
    }: {
      lang: CvLanguage;
    }): Promise<Result<void, "not_found" | "reset_limit">> => {
      if (!(await readState())) return fail("not_found");
      if (!(await takeReset(db, userId, new Date(clock.now())))) return fail("reset_limit");
      return (await seedSandbox(deps, userId, { lang, replace: true }))
        ? ok(undefined)
        : fail("not_found");
    },
    dismissWelcome: async (): Promise<Result<void, "not_found">> => {
      if (!(await readState())) return fail("not_found");
      await dismissWelcome(db, userId, new Date(clock.now()));
      return ok(undefined);
    },
  };
};
