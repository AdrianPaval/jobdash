"use server";

import { newInviteSchema, revokeInviteSchema } from "@jobdash/core/schemas";
import { defineAction } from "@/server/define-action";

export const createInvite = defineAction(
  { capability: "invite:create", input: newInviteSchema },
  (core, input) => core.admin.invites.create(input),
);

export const revokeInvite = defineAction(
  { capability: "invite:revoke", input: revokeInviteSchema },
  (core, input) => core.admin.invites.revoke(input),
);
