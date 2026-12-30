"use server";

import { deleteAccountSchema } from "@jobdash/core/schemas";
import { z } from "zod";
import { defineAction } from "@/server/define-action";

export const unlinkGitHub = defineAction(
  { capability: "account:manage", input: z.undefined(), fresh: true },
  (core) => core.account.unlinkGitHub(),
);

export const deleteAccount = defineAction(
  { capability: "account:manage", input: deleteAccountSchema, fresh: true },
  (core, input) => core.account.delete(input),
);
