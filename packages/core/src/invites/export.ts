import type { Db } from "@jobdash/db/client";
import { invite, inviteRedemption } from "@jobdash/db/schema/invites";
import { eq } from "drizzle-orm";
import { ROLE_NAMES } from "../access/index";

/** The invite this user joined with, for the data export. The owner has none. */
export async function exportInviteUsed(db: Db, userId: string) {
  const [found] = await db
    .select({ usedAt: inviteRedemption.claimedAt, role: invite.role, language: invite.lang })
    .from(inviteRedemption)
    .innerJoin(invite, eq(invite.id, inviteRedemption.inviteId))
    .where(eq(inviteRedemption.userId, userId));
  return found ? { ...found, role: ROLE_NAMES[found.role] } : null;
}
