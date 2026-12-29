import { INVITE_LANGUAGES, INVITE_ROLES } from "@jobdash/db/schema/invites";
import { z } from "zod";

/** How long an invite can stay open, in days. There is no "never" (ADR 0021). */
export const INVITE_DAYS = [1, 7, 30] as const;
export const MAX_INVITE_USES = 10;

/** A guest or a member. Nothing outside the bootstrap script can name the owner. */
export const invitedRoleSchema = z.enum(INVITE_ROLES);
export type InvitedRole = z.infer<typeof invitedRoleSchema>;

/** What the owner chooses for a new invite. */
export const newInviteSchema = z
  .object({
    role: invitedRoleSchema,
    lang: z.enum(INVITE_LANGUAGES),
    days: z.literal(INVITE_DAYS),
    maxUses: z.int().min(1).max(MAX_INVITE_USES),
    /** Only this address may use it. */
    email: z.email().optional(),
  })
  .refine(({ email, maxUses }) => !email || maxUses === 1, { path: ["maxUses"] });
export type NewInvite = z.infer<typeof newInviteSchema>;

/** Which invite to stop. */
export const revokeInviteSchema = z.object({ id: z.string() });
