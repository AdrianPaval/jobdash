import { session, user, verification } from "@jobdash/db/schema/auth";
import { and, desc, eq, exists, ne, sql } from "drizzle-orm";
import { can, type Actor, type Capability } from "../access/index";
import { spendingByUser, type UserSpending } from "../ai/index";
import type { Deps } from "../create-core";
import type { InvitedRole } from "../invites/schemas";
import { invitesOf } from "../invites/uses";
import { randomBase32 } from "../random";
import { fail, ok, type Result } from "../result";
import { deletionDate } from "./guest-expiry";
import { purgeUser } from "./purge";

const RESET_LINK_LASTS_MS = 60 * 60 * 1000;
/** Where Better Auth's `/reset-password` looks for a token. */
const RESET_PREFIX = "reset-password:";

/** A user as the owner sees them. Never anything they made (ADR 0021). */
export type UserListItem = {
  id: string;
  email: string;
  role: InvitedRole;
  isBanned: boolean;
  createdAt: Date;
  /** Null for an account from before this was recorded. */
  lastActiveAt: Date | null;
  /** From when on a guest may be deleted, unless they come back. Null for a member. */
  deletesOn: Date | null;
  /** The invite they joined with. */
  invite: { id: string; createdAt: Date } | null;
  /** What their AI calls cost, in US dollars. */
  aiSpending: UserSpending;
};

type Outcome<T = void> = Promise<Result<T, "not_found">>;

export function createUsers(deps: Deps, actor: Actor) {
  const { db, clock, ids } = deps;
  /** The owner is never the target: nobody else could undo it. */
  const target = (id: string) => and(eq(user.id, id), ne(user.role, "admin"));
  const targetExists = (id: string) =>
    exists(
      db
        .select({ one: sql`1` })
        .from(user)
        .where(target(id)),
    );

  const setBanned = (id: string, banned: boolean) =>
    db.batch([
      db
        .update(user)
        .set({ banned, banExpires: null, updatedAt: new Date(clock.now()) })
        .where(target(id)),
      db.delete(session).where(and(eq(session.userId, id), targetExists(id))),
    ]);

  async function change(
    id: string,
    capability: Capability,
    values: Partial<typeof user.$inferInsert>,
  ) {
    if (!can(actor.role, capability)) return fail("not_found");
    const { meta } = await db
      .update(user)
      .set({ ...values, updatedAt: new Date(clock.now()) })
      .where(target(id));
    return meta.changes === 1 ? ok(undefined) : fail("not_found");
  }

  return {
    /** Every guest and member, the newest first. */
    list: async (): Outcome<UserListItem[]> => {
      if (!can(actor.role, "user:list")) return fail("not_found");
      const [users, invites] = await db.batch([
        db
          .select({
            id: user.id,
            email: user.email,
            role: user.role,
            banned: user.banned,
            createdAt: user.createdAt,
            lastActiveAt: user.lastActiveAt,
          })
          .from(user)
          .orderBy(desc(user.createdAt), desc(user.id)),
        invitesOf(db),
      ]);
      const spending = await spendingByUser(db, clock.now());
      const inviteOf = new Map(
        invites.map(({ userId, inviteId, createdAt }) => [userId, { id: inviteId, createdAt }]),
      );
      return ok(
        users.flatMap(({ banned, role, ...rest }) =>
          role === "admin"
            ? []
            : [
                {
                  ...{ ...rest, role, isBanned: banned === true },
                  deletesOn: deletionDate({ ...rest, role }),
                  invite: inviteOf.get(rest.id) ?? null,
                  aiSpending: spending.get(rest.id) ?? { day: 0, month: 0 },
                },
              ],
        ),
      );
    },
    /** Refuses every sign-in from now on and ends the sessions there are, in one step. */
    ban: async ({ id }: { id: string }): Outcome => {
      if (!can(actor.role, "user:ban")) return fail("not_found");
      const [{ meta }] = await setBanned(id, true);
      return meta.changes === 1 ? ok(undefined) : fail("not_found");
    },
    /** Whatever session a sign-in under way at the ban still made goes too, or it would work again. */
    unban: async ({ id }: { id: string }): Outcome => {
      if (!can(actor.role, "user:ban")) return fail("not_found");
      const [{ meta }] = await setBanned(id, false);
      return meta.changes === 1 ? ok(undefined) : fail("not_found");
    },
    /** Removes the account and everything in it. */
    delete: async ({ id }: { id: string }): Outcome => {
      if (!can(actor.role, "user:delete")) return fail("not_found");
      const [found] = await db.select({ id: user.id }).from(user).where(target(id));
      if (!found) return fail("not_found");
      await purgeUser(deps, id);
      return ok(undefined);
    },
    /** A new guest counts as active today, so that guest expiry can't take them tonight (ADR 0023). */
    setRole: ({ id, role }: { id: string; role: InvitedRole }): Outcome =>
      change(id, "user:set-role", {
        role,
        ...(role === "user" && { lastActiveAt: new Date(clock.now()) }),
      }),
    /** The token of a link that sets a new password, once, within the hour. It replaces an earlier one. */
    createResetLink: async ({ id }: { id: string }): Outcome<{ token: string }> => {
      if (!can(actor.role, "user:create-reset-link")) return fail("not_found");
      const [found] = await db.select({ id: user.id }).from(user).where(target(id));
      if (!found) return fail("not_found");
      const token = randomBase32(32);
      const now = clock.now();
      const isReset = sql`instr(${verification.identifier}, ${RESET_PREFIX}) = 1`;
      await db.batch([
        db.delete(verification).where(and(eq(verification.value, id), isReset)),
        db.insert(verification).values({
          id: ids.new(),
          identifier: `${RESET_PREFIX}${token}`,
          value: id,
          expiresAt: new Date(now + RESET_LINK_LASTS_MS),
          createdAt: new Date(now),
          updatedAt: new Date(now),
        }),
      ]);
      return ok({ token });
    },
  };
}
