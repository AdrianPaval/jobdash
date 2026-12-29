import { invite, inviteRedemption, type INVITE_LANGUAGES } from "@jobdash/db/schema/invites";
import { and, eq, exists, sql } from "drizzle-orm";
import type { Deps } from "../create-core";
import { insertIf } from "../insert-capped";
import { fail, ok, type Result } from "../result";
import { returnCheck, takeCheck } from "./check-limit";
import { hashCode } from "./code";
import type { InvitedRole } from "./schemas";
import { isOpen } from "./uses";

/** Longer than any way to type a code. Hashing more would be work for nothing. */
const MAX_TYPED = 100;

type CheckedCode = { inviteId: string; lang: (typeof INVITE_LANGUAGES)[number] };

/** Whether a code opens an invite. The answer never says why it doesn't. */
export async function checkCode(
  deps: Deps,
  { code, address }: { code: string; address: string },
): Promise<Result<CheckedCode, "invite_invalid" | "too_many">> {
  if (!(await takeCheck(deps, address))) return fail("too_many");
  const [found] = await deps.db
    .select({ inviteId: invite.id, lang: invite.lang })
    .from(invite)
    .where(
      and(
        eq(invite.codeHash, await hashCode(code.slice(0, MAX_TYPED))),
        isOpen(deps.db, deps.clock.now()),
      ),
    );
  if (!found) return fail("invite_invalid");
  await returnCheck(deps, address);
  return ok(found);
}

type Claim = { inviteId: string; userId: string; email: string };

/**
 * Takes one use for a user who is about to be created. The statement that takes it also checks that
 * one is left, so two people can't share the last.
 */
export async function claimUse(
  { db, clock, ids }: Deps,
  { inviteId, userId, email }: Claim,
): Promise<Result<{ role: InvitedRole }, "invite_invalid" | "invite_email_mismatch">> {
  const [wanted] = await db
    .select({ role: invite.role, email: invite.email })
    .from(invite)
    .where(and(eq(invite.id, inviteId), isOpen(db, clock.now())));
  if (!wanted) return fail("invite_invalid");
  if (wanted.email && wanted.email !== email.toLowerCase()) return fail("invite_email_mismatch");
  const now = clock.now();
  const { meta } = await insertIf(
    db,
    inviteRedemption,
    { id: ids.new(), inviteId, userId, claimedAt: new Date(now) },
    exists(
      db
        .select({ one: sql`1` })
        .from(invite)
        .where(and(eq(invite.id, inviteId), isOpen(db, now))),
    ),
  );
  return meta.changes === 1 ? ok({ role: wanted.role }) : fail("invite_invalid");
}
