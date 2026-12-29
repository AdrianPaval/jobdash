import type { Db } from "@jobdash/db/client";
import { invite, inviteRedemption } from "@jobdash/db/schema/invites";
import { and, eq, gt, inArray, isNotNull, isNull, lte, not, or, sql } from "drizzle-orm";
import { userExists } from "../access/user-exists";

/** A sign-up takes seconds. A claim without a user after this long belongs to one that crashed. */
const CLAIM_LASTS_MS = 10 * 60_000;

/** Whether a redemption counts: its user exists, or did, or is being created right now. */
export const isSpent = (now: number) =>
  or(
    isNull(inviteRedemption.userId),
    userExists(inviteRedemption.userId),
    gt(inviteRedemption.claimedAt, new Date(now - CLAIM_LASTS_MS)),
  );

/** Whoever claimed a use too long ago to be still signing up. */
export const pastClaimants = (db: Db, now: number) =>
  db
    .select({ userId: inviteRedemption.userId })
    .from(inviteRedemption)
    .where(
      and(
        isNotNull(inviteRedemption.userId),
        lte(inviteRedemption.claimedAt, new Date(now - CLAIM_LASTS_MS)),
      ),
    );

/** Whether an invite can still be used. */
export const isOpen = (db: Db, now: number) =>
  and(
    isNull(invite.revokedAt),
    gt(invite.expiresAt, new Date(now)),
    sql`${db
      .select({ uses: sql`count(*)` })
      .from(inviteRedemption)
      .where(and(eq(inviteRedemption.inviteId, invite.id), isSpent(now)))} < ${invite.maxUses}`,
  );

/** Gives back the use of a user who doesn't exist. */
export const releaseClaim = (db: Db, userId: string) =>
  db
    .delete(inviteRedemption)
    .where(and(eq(inviteRedemption.userId, userId), not(userExists(inviteRedemption.userId))));

/** Forgets who used an invite, but not that it was used: otherwise a used code would work again. */
export const forgetRedeemer = (db: Db, userId: string) =>
  [
    db
      .update(invite)
      .set({ email: null })
      .where(
        and(
          isNotNull(invite.email),
          inArray(
            invite.id,
            db
              .select({ id: inviteRedemption.inviteId })
              .from(inviteRedemption)
              .where(eq(inviteRedemption.userId, userId)),
          ),
        ),
      ),
    db.update(inviteRedemption).set({ userId: null }).where(eq(inviteRedemption.userId, userId)),
  ] as const;

/** The invite that each of these users came with. */
export const invitesOf = (db: Db) =>
  db
    .select({
      userId: inviteRedemption.userId,
      inviteId: invite.id,
      createdAt: invite.createdAt,
    })
    .from(inviteRedemption)
    .innerJoin(invite, eq(invite.id, inviteRedemption.inviteId))
    .where(isNotNull(inviteRedemption.userId));
