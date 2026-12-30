import { userPref } from "@jobdash/db/schema/account";
import { eq } from "drizzle-orm";
import { can, type Actor } from "../access/index";
import type { Deps } from "../create-core";
import { fail, ok, type Result } from "../result";
import {
  deleteOwnAccount,
  readSignInMethods,
  unlinkGitHub,
  type SignInMethods,
} from "../users/own-account";
import { exportData } from "./export-data";
import { DEFAULT_SCOPE, type Scope } from "./scope";

export type { Scope, SignInMethods };

export const createAccount = (deps: Deps, actor: Actor) => {
  const { db, clock } = deps;
  const mayManage = can(actor.role, "account:manage");
  return {
    /** The scope this user chose last. */
    scope: async (): Promise<Result<Scope, "not_found">> => {
      if (!mayManage) return fail("not_found");
      const [saved] = await db
        .select({ remote: userPref.scopeRemote, italy: userPref.scopeItaly })
        .from(userPref)
        .where(eq(userPref.userId, actor.userId));
      return ok(saved ?? DEFAULT_SCOPE);
    },
    saveScope: async ({ remote, italy }: Scope): Promise<Result<void, "not_found">> => {
      if (!mayManage) return fail("not_found");
      const scope = { scopeRemote: remote, scopeItaly: italy, updatedAt: new Date(clock.now()) };
      await db
        .insert(userPref)
        .values({ userId: actor.userId, ...scope })
        .onConflictDoUpdate({ target: userPref.userId, set: scope });
      return ok(undefined);
    },
    signInMethods: async (): Promise<Result<SignInMethods, "not_found">> =>
      mayManage ? ok(await readSignInMethods(db, actor.userId)) : fail("not_found"),
    /** Refused when there is no password, because nobody could sign in any more. */
    unlinkGitHub: async (): Promise<Result<void, "not_found" | "last_sign_in_method">> => {
      if (!mayManage) return fail("not_found");
      if (await unlinkGitHub(db, actor.userId)) return ok(undefined);
      const { hasGitHub } = await readSignInMethods(db, actor.userId);
      return hasGitHub ? fail("last_sign_in_method") : ok(undefined); // it was gone already
    },
    /** Everything the app holds about them, as a ZIP. */
    exportData: async (): Promise<Result<{ fileName: string; zip: Uint8Array }, "not_found">> =>
      mayManage ? ok(await exportData(deps, actor.userId)) : fail("not_found"),
    /** For good, with everything in it. The owner has no such right. */
    delete: async ({
      email,
    }: {
      email: string;
    }): Promise<Result<void, "not_found" | "wrong_email">> => {
      if (!mayManage || actor.role === "admin") return fail("not_found");
      return (await deleteOwnAccount(deps, actor.userId, email))
        ? ok(undefined)
        : fail("wrong_email");
    },
  };
};
