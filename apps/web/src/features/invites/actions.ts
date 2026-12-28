"use server";

import { newInviteSchema } from "@jobdash/core/schemas";
import { z } from "zod";
import { defineAction } from "@/server/define-action";

export const createInvite = defineAction(
  { capability: "invite:create", input: newInviteSchema },
  (core, input) => core.admin.invites.create(input),
);

export const revokeInvite = defineAction(
  { capability: "invite:revoke", input: z.object({ id: z.string() }) },
  (core, input) => core.admin.invites.revoke(input),
);
