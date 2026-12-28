"use server";

import { invitedRoleSchema } from "@jobdash/core/schemas";
import { z } from "zod";
import { defineAction } from "@/server/define-action";

const target = z.object({ id: z.string() });

export const banUser = defineAction({ capability: "user:ban", input: target }, (core, input) =>
  core.admin.users.ban(input),
);

export const unbanUser = defineAction({ capability: "user:ban", input: target }, (core, input) =>
  core.admin.users.unban(input),
);

export const setUserRole = defineAction(
  { capability: "user:set-role", input: target.extend({ role: invitedRoleSchema }) },
  (core, input) => core.admin.users.setRole(input),
);

export const createResetLink = defineAction(
  { capability: "user:create-reset-link", input: target, fresh: true },
  (core, input) => core.admin.users.createResetLink(input),
);

export const deleteUser = defineAction(
  { capability: "user:delete", input: target, fresh: true },
  (core, input) => core.admin.users.delete(input),
);
