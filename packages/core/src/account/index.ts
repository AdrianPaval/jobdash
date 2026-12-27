import { userPref } from "@jobdash/db/schema/account";
import { eq } from "drizzle-orm";
import { can, type Actor } from "../access/index";
import type { Deps } from "../create-core";
import { fail, ok, type Result } from "../result";

/** Which jobs a user looks at. Both on: remote jobs open to Italy. Both off: Global. */
export type Scope = { remote: boolean; italy: boolean };

const DEFAULT_SCOPE: Scope = { remote: true, italy: true };

export const createAccount = ({ db, clock }: Deps, actor: Actor) => ({
  /** The scope this user chose last. */
  scope: async (): Promise<Result<Scope, "not_found">> => {
    if (!can(actor.role, "account:manage")) return fail("not_found");
    const [saved] = await db
      .select({ remote: userPref.scopeRemote, italy: userPref.scopeItaly })
      .from(userPref)
      .where(eq(userPref.userId, actor.userId));
    return ok(saved ?? DEFAULT_SCOPE);
  },
  saveScope: async ({ remote, italy }: Scope): Promise<Result<void, "not_found">> => {
    if (!can(actor.role, "account:manage")) return fail("not_found");
    const scope = { scopeRemote: remote, scopeItaly: italy, updatedAt: new Date(clock.now()) };
    await db
      .insert(userPref)
      .values({ userId: actor.userId, ...scope })
      .onConflictDoUpdate({ target: userPref.userId, set: scope });
    return ok(undefined);
  },
});
