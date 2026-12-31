import type { Db } from "@jobdash/db/client";
import { user } from "@jobdash/db/schema/auth";
import { and, eq, exists, isNull, lt, ne, or, sql, type SQL } from "drizzle-orm";
import { deletionDate } from "./guest-expiry";

/** Each one replaces all a guest has, so nobody needs many (ADR 0023). */
const RESETS_PER_DAY = 5;

const guest = (userId: string) => and(eq(user.id, userId), eq(user.role, "user"));

/** Whether this user is a guest now, whatever their session says. */
export const isGuest = (db: Db, userId: string) =>
  exists(
    db
      .select({ one: sql`1` })
      .from(user)
      .where(guest(userId)),
  );

/** What `core/sandbox` keeps on the user. Null when they aren't a guest. */
export async function readSandboxState(db: Db, userId: string) {
  const [found] = await db
    .select({
      role: user.role,
      createdAt: user.createdAt,
      lastActiveAt: user.lastActiveAt,
      seedVersion: user.sandboxSeedVersion,
      welcomeDismissedAt: user.welcomeDismissedAt,
    })
    .from(user)
    .where(guest(userId));
  if (!found) return null;
  const deletesOn = deletionDate(found);
  if (!deletesOn) return null;
  return {
    deletesOn,
    isSeeded: found.seedVersion !== null,
    isWelcomeDismissed: found.welcomeDismissedAt !== null,
  };
}

export const markSeeded = (db: Db, userId: string, version: number, condition: SQL) =>
  db
    .update(user)
    .set({ sandboxSeedVersion: version })
    .where(and(guest(userId), condition));

export async function dismissWelcome(db: Db, userId: string, now: Date) {
  await db
    .update(user)
    .set({ welcomeDismissedAt: now })
    .where(and(guest(userId), isNull(user.welcomeDismissedAt)));
}

/** Takes one of the day's resets. The statement that counts also checks, so none is taken twice. */
export async function takeReset(db: Db, userId: string, now: Date) {
  const today = now.toISOString().slice(0, 10);
  const { meta } = await db
    .update(user)
    .set({
      sandboxResetsOn: today,
      sandboxResets: sql`case when ${user.sandboxResetsOn} = ${today} then ${user.sandboxResets} + 1 else 1 end`,
    })
    .where(
      and(
        guest(userId),
        or(
          isNull(user.sandboxResetsOn),
          ne(user.sandboxResetsOn, today),
          lt(user.sandboxResets, RESETS_PER_DAY),
        ),
      ),
    );
  return meta.changes === 1;
}
