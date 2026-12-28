import type { Db } from "@jobdash/db/client";
import { inviteCheck } from "@jobdash/db/schema/invites";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import type { Deps } from "../create-core";

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
/** Wrong codes allowed per address (ADR 0021). The shortest first: what it refuses doesn't use up the day. */
const LIMITS = [
  { periodMs: 10 * MINUTE_MS, max: 5 },
  { periodMs: DAY_MS, max: 20 },
];

const startOf = (periodMs: number, now: number) => new Date(now - (now % periodMs));

/** Counts a check before its answer is known, so that many at once can't slip past. */
export async function takeCheck({ db, clock }: Deps, address: string) {
  const now = clock.now();
  await db.delete(inviteCheck).where(lt(inviteCheck.startedAt, new Date(now - DAY_MS)));
  for (const { periodMs, max } of LIMITS) {
    const { meta } = await db
      .insert(inviteCheck)
      .values({ address, periodMs, startedAt: startOf(periodMs, now), count: 1 })
      .onConflictDoUpdate({
        target: [inviteCheck.address, inviteCheck.periodMs, inviteCheck.startedAt],
        set: { count: sql`${inviteCheck.count} + 1` },
        setWhere: lt(inviteCheck.count, max),
      });
    if (meta.changes === 0) return false;
  }
  return true;
}

/** Gives a check back, because its code was right. */
export async function returnCheck({ db, clock }: Deps, address: string) {
  const giveBack = (db: Db, periodMs: number) =>
    db
      .update(inviteCheck)
      .set({ count: sql`${inviteCheck.count} - 1` })
      .where(
        and(
          eq(inviteCheck.address, address),
          eq(inviteCheck.periodMs, periodMs),
          eq(inviteCheck.startedAt, startOf(periodMs, clock.now())),
          gt(inviteCheck.count, 0),
        ),
      );
  const [short, day] = LIMITS.map(({ periodMs }) => giveBack(db, periodMs));
  if (short && day) await db.batch([short, day]);
}
