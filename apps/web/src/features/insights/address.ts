import type { Scope } from "@jobdash/core";
import { scopeName } from "@/features/jobs/address";

/** What the page is about. Without a role, the one that the active CV aims at. */
export type Market = Scope & { roleId: number | null };

/** All tech roles, in the address and in the picker. The core calls them 0. */
export const ALL_ROLES = "all";

/** The address always names the scope, so that everyone who opens it sees the same numbers. */
export function addressOf({ roleId, ...scope }: Market) {
  const parts = new URLSearchParams();
  if (roleId !== null) parts.set("role", roleId === 0 ? ALL_ROLES : String(roleId));
  parts.set("scope", scopeName(scope));
  return `/insights?${parts}`;
}
