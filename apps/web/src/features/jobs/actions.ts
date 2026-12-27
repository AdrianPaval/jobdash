"use server";

import { defineAction } from "@/server/define-action";
import { scopeSchema } from "./schemas";

/** Remembers the two toggles for the user's next visit. */
export const saveScope = defineAction(
  { capability: "account:manage", input: scopeSchema },
  (core, scope) => core.account.saveScope(scope),
);
