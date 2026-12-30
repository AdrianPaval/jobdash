import { describe, expect, test } from "vitest";
import { steppingClock } from "../testing/fakes";
import { can, isFresh, type Actor, type Capability, type Role } from "./index";

const GUEST = "user";
const MEMBER = "member";
const OWNER = "admin";
const everyone: Role[] = [GUEST, MEMBER, OWNER];

/** The matrix of ADR 0021, written out by hand. A new capability needs a row here to compile. */
const MATRIX: Record<Capability, Role[]> = {
  "job:read": everyone,
  "application:manage": everyone,
  "cv:manage": everyone,
  "cv:clone": everyone,
  "cv:import": everyone,
  "cv:export": everyone,
  "insight:read": everyone,
  "ai:use": everyone,
  "ai:choose-provider": everyone,
  "source:read": everyone,
  "account:manage": everyone,
  "account:delete": [GUEST, MEMBER],
  "sandbox:reset": [GUEST],
  "unmapped-term:review": [OWNER],
  "source:manage": [OWNER],
  "company:manage": [OWNER],
  "ai-settings:manage": [OWNER],
  "invite:create": [OWNER],
  "invite:list": [OWNER],
  "invite:revoke": [OWNER],
  "user:list": [OWNER],
  "user:get": [OWNER],
  "user:ban": [OWNER],
  "user:delete": [OWNER],
  "user:set-role": [OWNER],
  "user:create-reset-link": [OWNER],
};

describe.each(Object.entries(MATRIX) as [Capability, Role[]][])("%s", (capability, allowed) => {
  test.each(everyone)("%s", (role) => {
    expect(can(role, capability)).toBe(allowed.includes(role));
  });
});

test("a sign-in counts as fresh for 15 minutes", () => {
  const signedInAt = new Date("2026-06-15T10:00:00Z");
  const actor: Actor = { userId: "u1", role: "admin", twoFactorPassed: true, signedInAt };
  const at = (time: string) => isFresh(actor, steppingClock(new Date(time)));
  expect(at("2026-06-15T10:15:00Z")).toBe(true);
  expect(at("2026-06-15T10:15:01Z")).toBe(false);
});

// `pnpm typecheck` runs this one.
test("an owner who hasn't passed the second factor doesn't compile as an actor", () => {
  const session = { userId: "u1", signedInAt: new Date(0) };
  // @ts-expect-error -- the owner needs a code
  const owner: Actor = { ...session, role: "admin", twoFactorPassed: false };
  expect(owner).toBeDefined();
});
