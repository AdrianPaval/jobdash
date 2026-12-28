"use server";

import { newRoleSchema, userTargetSchema } from "@jobdash/core/schemas";
import { defineAction } from "@/server/define-action";

export const banUser = defineAction(
  { capability: "user:ban", input: userTargetSchema },
  (core, input) => core.admin.users.ban(input),
);

export const unbanUser = defineAction(
  { capability: "user:ban", input: userTargetSchema },
  (core, input) => core.admin.users.unban(input),
);

export const setUserRole = defineAction(
  { capability: "user:set-role", input: newRoleSchema },
  (core, input) => core.admin.users.setRole(input),
);

export const createResetLink = defineAction(
  { capability: "user:create-reset-link", input: userTargetSchema, fresh: true },
  (core, input) => core.admin.users.createResetLink(input),
);

export const deleteUser = defineAction(
  { capability: "user:delete", input: userTargetSchema, fresh: true },
  (core, input) => core.admin.users.delete(input),
);
