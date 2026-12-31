import { invite, inviteRedemption } from "@jobdash/db/schema/invites";
import { count, desc, eq, isNull, and } from "drizzle-orm";
import { can, type Actor } from "../access/index";
import type { Deps } from "../create-core";
import { fail, ok, type Result } from "../result";
import { hashCode, newCode } from "./code";
import type { NewInvite } from "./schemas";
import { isSpent } from "./uses";

const DAY_MS = 24 * 60 * 60 * 1000;

type StoredInvite = typeof invite.$inferSelect;
export type InviteStatus = "active" | "used_up" | "expired" | "revoked";
/** An invite as the owner sees it. The code is gone for good by then. */
export type InviteListItem = Pick<
  StoredInvite,
  "id" | "email" | "role" | "lang" | "maxUses" | "expiresAt" | "createdAt"
> & { uses: number; status: InviteStatus };

function statusOf({ revokedAt, expiresAt, maxUses }: StoredInvite, uses: number, now: number) {
  if (revokedAt) return "revoked";
  if (uses >= maxUses) return "used_up";
  return expiresAt.getTime() <= now ? "expired" : "active";
}

export const createInvites = ({ db, clock, ids }: Deps, actor: Actor) => ({
  /** Issues an invite. This answer is the only place its code ever appears. */
  create: async ({
    days,
    email,
    ...rest
  }: NewInvite): Promise<Result<{ id: string; code: string }, "not_found">> => {
    if (!can(actor.role, "invite:create")) return fail("not_found");
    const [id, code, now] = [ids.new(), newCode(), clock.now()];
    await db.insert(invite).values({
      ...rest,
      id,
      codeHash: await hashCode(code),
      createdBy: actor.userId,
      email: email?.toLowerCase() ?? null,
      expiresAt: new Date(now + days * DAY_MS),
      createdAt: new Date(now),
    });
    return ok({ id, code });
  },
  /** Every invite, the newest first. */
  list: async (): Promise<Result<InviteListItem[], "not_found">> => {
    if (!can(actor.role, "invite:list")) return fail("not_found");
    const now = clock.now();
    const [stored, used] = await db.batch([
      db.select().from(invite).orderBy(desc(invite.createdAt), desc(invite.id)),
      db
        .select({ id: inviteRedemption.inviteId, uses: count() })
        .from(inviteRedemption)
        .where(isSpent(now))
        .groupBy(inviteRedemption.inviteId),
    ]);
    const usesOf = new Map(used.map(({ id, uses }) => [id, uses]));
    return ok(
      stored.map((row) => {
        const uses = usesOf.get(row.id) ?? 0;
        const { id, email, role, lang, maxUses, expiresAt, createdAt } = row;
        const status = statusOf(row, uses, now);
        return { id, email, role, lang, maxUses, expiresAt, createdAt, uses, status };
      }),
    );
  },
  /** Stops an invite. Accounts that came from it stay. */
  revoke: async ({ id }: { id: string }): Promise<Result<void, "not_found">> => {
    if (!can(actor.role, "invite:revoke")) return fail("not_found");
    const { meta } = await db
      .update(invite)
      .set({ revokedAt: new Date(clock.now()) })
      .where(and(eq(invite.id, id), isNull(invite.revokedAt)));
    return meta.changes === 1 ? ok(undefined) : fail("not_found");
  },
});
