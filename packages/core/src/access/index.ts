import { roleSchema, type Role } from "@jobdash/db/schema/auth";
import { createAccessControl } from "better-auth/plugins/access";
import type { Clock } from "../clock";

export { roleSchema, type Role };

/** Every capability there is, as `resource: [actions]`. ADR 0021 has the matrix. */
const statements = {
  job: ["read"],
  application: ["manage"],
  cv: ["manage", "clone", "import", "export"],
  insight: ["read"],
  ai: ["use", "choose-provider"],
  source: ["read", "manage"],
  account: ["manage", "delete"],
  sandbox: ["reset"],
  "unmapped-term": ["review"],
  company: ["manage"],
  "ai-settings": ["manage"],
  invite: ["create", "list", "revoke"],
  // Better Auth's admin plugin asks for these by name. It also knows "impersonate": nobody has it.
  user: ["list", "get", "ban", "delete", "set-role", "create-reset-link"],
} as const;

type Statements = typeof statements;
type Resource = keyof Statements;
export type Capability = {
  [R in Resource]: `${R}:${Statements[R][number]}`;
}[Resource];

const accessControl = createAccessControl(statements);

const everyone = {
  job: ["read"],
  application: ["manage"],
  cv: ["manage", "clone", "import", "export"],
  insight: ["read"],
  ai: ["use", "choose-provider"],
  source: ["read"],
  account: ["manage"],
} as const;

const roles = {
  admin: accessControl.newRole({
    ...everyone,
    source: ["read", "manage"],
    "unmapped-term": ["review"],
    company: ["manage"],
    "ai-settings": ["manage"],
    invite: ["create", "list", "revoke"],
    user: ["list", "get", "ban", "delete", "set-role", "create-reset-link"],
  }),
  member: accessControl.newRole({ ...everyone, account: ["manage", "delete"] }),
  user: accessControl.newRole({
    ...everyone,
    account: ["manage", "delete"],
    sandbox: ["reset"],
  }),
} satisfies Record<Role, unknown>;

/** The same map, in the form Better Auth's admin plugin takes. */
export const roleOptions = { ac: accessControl, roles, defaultRole: "user" };

/** Whether a role has a capability: the one question every rule about roles comes down to. */
export function can(role: Role, capability: Capability): boolean {
  const [resource = "", action = ""] = capability.split(":");
  return roles[role].authorize({ [resource]: [action] }).success;
}

/** What we call each role (GLOSSARY.md), for whoever reads a data export. */
export const ROLE_NAMES = {
  admin: "owner",
  member: "member",
  user: "guest",
} as const satisfies Record<Role, string>;

export const isOwner = (user: object) => "role" in user && user.role === "admin";

/**
 * Who a request acts as: a verified session. An owner without the second factor isn't an actor, so
 * the type doesn't allow one.
 */
export type Actor = { userId: string; signedInAt: Date } & (
  | { role: "admin"; twoFactorPassed: true }
  | { role: Exclude<Role, "admin">; twoFactorPassed: boolean }
);

const FRESH_FOR_MS = 15 * 60 * 1000;

/** Destructive actions, and a new way into an account, need a sign-in from the last 15 minutes (ADR 0021). */
export const isFresh = ({ signedInAt }: Pick<Actor, "signedInAt">, clock: Clock) =>
  clock.now() - signedInAt.getTime() <= FRESH_FOR_MS;
