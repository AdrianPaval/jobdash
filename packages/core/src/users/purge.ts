import type { Db } from "@jobdash/db/client";
import { account, user, verification } from "@jobdash/db/schema/auth";
import { and, eq, inArray, not, notExists, sql, type SQL } from "drizzle-orm";
import { userExists } from "../access/user-exists";
import type { Deps } from "../create-core";
import { forgetRedeemer, pastClaimants, releaseClaim } from "../invites/uses";

/** Better Auth's rows without a user column: they hold the ID inside `value`. */
function forgetVerifications(db: Db, userId: string) {
  const isTheirs = and(sql`instr(${verification.value}, ${userId}) > 0`, isGone(userId));
  return [
    // A sign-in waiting for its code also has a row that counts the attempts.
    db.delete(verification).where(
      inArray(
        verification.identifier,
        db
          .select({ identifier: sql`'2fa-attempts-' || ${verification.identifier}` })
          .from(verification)
          .where(isTheirs),
      ),
    ),
    db.delete(verification).where(isTheirs),
  ] as const;
}

const isGone = (userId: string) => not(userExists(sql`${userId}`));

/**
 * The one way an account goes: the user, whose own rows follow by cascade, then everything else that
 * points at the person. Their files join it with the first upload (issue 4.4). With a condition, the
 * same batch checks it, and a user who doesn't meet it keeps everything. Returns whether they went.
 */
export async function purgeUser({ db }: Deps, userId: string, condition?: SQL): Promise<boolean> {
  const [{ meta }] = await db.batch([
    db.delete(user).where(and(eq(user.id, userId), condition)),
    ...forgetVerifications(db, userId),
    ...forgetRedeemer(db, userId),
  ]);
  return meta.changes > 0;
}

/** Whether nobody can sign in as a user. */
const hasNoAccount = (db: Db) =>
  notExists(
    db
      .select({ one: sql`1` })
      .from(account)
      .where(eq(account.userId, user.id)),
  );

/**
 * After a sign-up, whatever became of it: a user nobody can sign in as is removed, and an invite's use
 * without a user is given back. A finished sign-up stays as it is, so this may be repeated.
 */
export async function settleSignUp({ db }: Deps, userId: string) {
  await db.batch([
    db.delete(user).where(and(eq(user.id, userId), hasNoAccount(db))),
    releaseClaim(db, userId),
  ]);
}

/** Removes the users of sign-ups that crashed before they were settled. Their claims then stop counting. */
export async function removeHalfMadeUsers({ db, clock }: Deps) {
  await db
    .delete(user)
    .where(and(inArray(user.id, pastClaimants(db, clock.now())), hasNoAccount(db)));
}
