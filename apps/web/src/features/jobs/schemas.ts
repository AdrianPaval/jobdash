import "server-only"; // Zod stays out of the browser (ADR 0015)
import type { Scope } from "@jobdash/core";
import { z } from "zod";
import { FIRST_DIRECTION, SCOPES, type SearchAddress } from "./address";

export const scopeSchema = z.object({ remote: z.boolean(), italy: z.boolean() });

/** Anyone can type an address, so what isn't valid counts as not there. */
const parametersSchema = z.object({
  q: z
    .string()
    .transform((query) => query.trim().slice(0, 200))
    .catch(""),
  scope: z
    .enum(SCOPES)
    .transform((name): Scope => ({
      remote: name.startsWith("remote"),
      italy: name.endsWith("italy"),
    }))
    .nullable()
    .catch(null),
  sort: z.enum(["posted", "title", "company"]).catch("posted"),
  dir: z.enum(["asc", "desc"]).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(100_000).catch(1),
  job: z.coerce.number().int().positive().nullable().catch(null),
});

/** Reads `/jobs`' address. The scope is null if it doesn't name one. */
export function readAddress(parameters: Record<string, string | string[] | undefined>) {
  const { q, scope, sort, dir, page, job } = parametersSchema.parse(parameters);
  const rest: Omit<SearchAddress, keyof Scope> = {
    query: q,
    sort,
    direction: dir ?? FIRST_DIRECTION[sort],
    page,
    job,
  };
  return { scope, rest };
}
