import type { Scope, TrendSpan } from "@jobdash/core";
import { scopeName } from "@/features/jobs/address";

/** What the page is about. Without a role, the one that the active CV aims at. */
export type Market = Scope & {
  roleId: number | null;
  /** How far back the trends go. A year, unless it says otherwise. */
  span?: TrendSpan;
  /** The skill whose trend is open. */
  skillId?: number | null;
};

export const SPANS = ["6m", "1y", "all"] as const satisfies TrendSpan[];
export const FIRST_SPAN: TrendSpan = "1y";

/** All tech roles, in the address and in the picker. The core calls them 0. */
export const ALL_ROLES = "all";

/** The address always names the scope, so that everyone who opens it sees the same numbers. */
export function addressOf({ roleId, span = FIRST_SPAN, skillId = null, ...scope }: Market) {
  const parts = new URLSearchParams();
  if (roleId !== null) parts.set("role", roleId === 0 ? ALL_ROLES : String(roleId));
  parts.set("scope", scopeName(scope));
  if (span !== FIRST_SPAN) parts.set("span", span);
  if (skillId !== null) parts.set("skill", String(skillId));
  return `/insights?${parts}`;
}
