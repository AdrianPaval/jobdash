import type { Db } from "@jobdash/db/client";
import { account, user, verification } from "@jobdash/db/schema/auth";
import { and, eq, inArray, notExists, sql } from "drizzle-orm";
import type { Deps } from "../create-core";
import { forgetRedeemer, releaseClaim } from "../invites/uses";

/** Better Auth's rows without a user column: they hold the ID inside `value`. */
export function forgetVerifications(db: Db, userId: string) {
  const isTheirs = sql`instr(${verification.value}, ${userId}) > 0`;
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

/**
 * The one way an account goes: everything that points at the person, then the user, whose other rows
 * follow by cascade. Their files join it with the first upload (issue 4.4).
 */
export async function purgeUser({ db }: Deps, userId: string) {
  await db.batch([
    ...forgetVerifications(db, userId),
    ...forgetRedeemer(db, userId),
    db.delete(user).where(eq(user.id, userId)),
  ]);
}

/**
 * After a sign-up, whatever became of it: a user nobody can sign in as is removed, and an invite's use
 * without a user is given back. A finished sign-up stays as it is, so this may be repeated.
 */
export async function settleSignUp({ db }: Deps, userId: string) {
  await db.batch([
    db.delete(user).where(
      and(
        eq(user.id, userId),
        notExists(
          db
            .select({ one: sql`1` })
            .from(account)
            .where(eq(account.userId, userId)),
        ),
      ),
    ),
    releaseClaim(db, userId),
  ]);
}
