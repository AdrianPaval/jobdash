import { user } from "@jobdash/db/schema/auth";
import { and, asc, eq, lte, sql } from "drizzle-orm";
import type { Deps } from "../create-core";
import { purgeUser } from "./purge";

const DAY = 24 * 60 * 60 * 1000;
/** What a guest is told (ADR 0023). */
const GUEST_LASTS_MS = 30 * DAY;
/** `last_active_at` is written once a day at most, so the last visit can be this much newer. */
const ACTIVITY_LAG_MS = DAY;
const PER_RUN = 50;

type Seen = Pick<typeof user.$inferSelect, "role" | "lastActiveAt" | "createdAt">;

/** From when on a user may be deleted if they don't come back. Null for everyone but guests. */
export const deletionDate = ({ role, lastActiveAt, createdAt }: Seen) =>
  role === "user" ? new Date((lastActiveAt ?? createdAt).getTime() + GUEST_LASTS_MS) : null;

/**
 * Deletes the guests who were away for too long, banned ones too (ADR 0023). Each deletion asks again
 * whether it still applies, so someone who comes back or becomes a member in the meantime is kept.
 */
export async function expireGuests(deps: Deps): Promise<{ deleted: number; failed: number }> {
  const { db, clock } = deps;
  const lastSeen = sql`coalesce(${user.lastActiveAt}, ${user.createdAt})`;
  const isExpired = and(
    eq(user.role, "user"),
    lte(lastSeen, clock.now() - GUEST_LASTS_MS - ACTIVITY_LAG_MS),
  );
  const expired = await db
    .select({ id: user.id })
    .from(user)
    .where(isExpired)
    .orderBy(asc(lastSeen))
    .limit(PER_RUN);
  let deleted = 0;
  let failed = 0;
  for (const { id } of expired)
    try {
      if (await purgeUser(deps, id, isExpired)) deleted++;
    } catch {
      failed++; // not the error: it can hold the user's ID, and one of them must not keep the others
    }
  return { deleted, failed };
}
