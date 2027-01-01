import "server-only"; // Zod stays out of the browser (ADR 0015)
import type { Scope } from "@jobdash/core";
import { z } from "zod";
import { SCOPE_NAMES, SCOPES } from "@/features/jobs/address";
import { ALL_ROLES, FIRST_SPAN, SPANS } from "./address";

/** Anyone can type an address, so what isn't valid counts as not there. */
const parametersSchema = z.object({
  role: z
    .union([z.literal(ALL_ROLES).transform(() => 0), z.coerce.number().int().positive()])
    .nullable()
    .catch(null),
  scope: z
    .enum(SCOPE_NAMES)
    .transform((name): Scope => SCOPES[name])
    .nullable()
    .catch(null),
  span: z.enum(SPANS).catch(FIRST_SPAN),
  skill: z.coerce.number().int().positive().nullable().catch(null),
});

/** Reads the page's address. The scope is null if it doesn't name one. */
export function readMarketAddress(parameters: Record<string, string | string[] | undefined>) {
  const { role, scope, span, skill } = parametersSchema.parse(parameters);
  return { roleId: role, scope, span, skillId: skill };
}
