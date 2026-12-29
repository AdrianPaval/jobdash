import { env } from "cloudflare:workers";
import { user } from "@jobdash/db/schema/auth";
import { eq, inArray } from "drizzle-orm";
import { expect, test } from "vitest";
import type { Role } from "../access/index";
import { makeOwner, makeUser, testCore } from "../testing/index";

const DAY = 24 * 60 * 60_000;
/** `last_active_at` is written once a day at most, so a visit can be a day newer than it says. */
const LIMIT = 31 * DAY;

/** Users whose last recorded activity was so many milliseconds ago. */
function start() {
  const world = testCore(env);
  const now = world.clock.now();
  const add = async (ago: number | null, values: Partial<typeof user.$inferInsert> = {}) => {
    const { id } = await makeUser(world, { role: (values.role ?? "user") as Role });
    const lastActiveAt = ago === null ? null : new Date(now - ago);
    await world.db
      .update(user)
      .set({ lastActiveAt, ...values })
      .where(eq(user.id, id));
    return id;
  };
  const expire = () => world.core.system().users.expireGuests();
  const left = async (...ids: string[]) => {
    const rows = await world.db.select({ id: user.id }).from(user).where(inArray(user.id, ids));
    return ids.filter((id) => rows.some((row) => row.id === id));
  };
  return { ...world, now, add, expire, left };
}

test("a guest goes after 31 days without a visit, a banned one too, and not a moment before", async () => {
  const { add, expire, left } = start();
  const gone = await add(LIMIT);
  const banned = await add(LIMIT, { banned: true });
  const kept = [await add(LIMIT - 1), await add(LIMIT - 1, { banned: true }), await add(0)];
  expect(await expire()).toEqual({ deleted: 2, failed: 0 });
  expect(await left(gone, banned, ...kept)).toEqual(kept);
  expect(await expire(), "again").toEqual({ deleted: 0, failed: 0 });
});

test("members and the owner stay, however long they were away", async () => {
  const world = start();
  const owner = await makeOwner(world);
  const long = { lastActiveAt: new Date(0), createdAt: new Date(0) };
  await world.db.update(user).set(long).where(eq(user.id, owner.userId));
  const member = await world.add(400 * DAY, { role: "member", createdAt: new Date(0) });
  const bannedMember = await world.add(400 * DAY, { role: "member", banned: true });
  const unseenMember = await world.add(null, { role: "member", createdAt: new Date(0) });
  const kept = [owner.userId, member, bannedMember, unseenMember];
  expect(await world.expire()).toEqual({ deleted: 0, failed: 0 });
  expect(await world.left(...kept)).toEqual(kept);
});

test("without a recorded visit, the days count from the sign-up", async () => {
  const { add, expire, left, now } = start();
  const old = await add(null, { createdAt: new Date(now - LIMIT) });
  const young = await add(null, { createdAt: new Date(now - LIMIT + 1) });
  expect(await expire()).toEqual({ deleted: 1, failed: 0 });
  expect(await left(old, young)).toEqual([young]);
});

test("a member who was away for long and becomes a guest isn't deleted that night", async () => {
  const world = start();
  const id = await world.add(400 * DAY, { role: "member", createdAt: new Date(0) });
  const { users } = world.core.as(await makeOwner(world)).admin;
  expect(await users.setRole({ id, role: "user" })).toMatchObject({ ok: true });
  world.clock.advance(DAY / 2);
  await world.expire();
  expect(await world.left(id)).toEqual([id]);
  world.clock.advance(LIMIT);
  await world.expire();
  expect(await world.left(id)).toEqual([]);
});

test("one that comes back, or becomes a member, while the run is under way is kept", async () => {
  const world = start();
  const ids = [await world.add(LIMIT + 3), await world.add(LIMIT + 2), await world.add(LIMIT + 1)];
  // Deleting the first one stands for the time that passes: the other two change just after.
  await env.DB.exec(
    `CREATE TRIGGER meanwhile AFTER DELETE ON user WHEN old.id = '${ids[0]}' BEGIN UPDATE user SET last_active_at = ${world.now} WHERE id = '${ids[1]}'; UPDATE user SET role = 'member' WHERE id = '${ids[2]}'; END`,
  );
  try {
    expect(await world.expire()).toEqual({ deleted: 1, failed: 0 });
  } finally {
    await env.DB.exec("DROP TRIGGER meanwhile");
  }
  expect(await world.left(...ids)).toEqual(ids.slice(1));
});

test("one deletion that fails doesn't keep the others", async () => {
  const world = start();
  const [stuck, other] = [await world.add(LIMIT + 1), await world.add(LIMIT)];
  await env.DB.exec(
    `CREATE TRIGGER broken BEFORE DELETE ON user WHEN old.id = '${stuck}' BEGIN SELECT RAISE(ABORT, 'broken'); END`,
  );
  try {
    expect(await world.expire()).toEqual({ deleted: 1, failed: 1 });
  } finally {
    await env.DB.exec("DROP TRIGGER broken");
  }
  expect(await world.left(stuck, other)).toEqual([stuck]);
  expect(await world.expire()).toEqual({ deleted: 1, failed: 0 });
});

test("a run deletes 50 at most, the longest away first", async () => {
  const { add, expire, left } = start();
  const ids: string[] = [];
  for (let n = 0; n < 51; n++) ids.push(await add(LIMIT + n));
  expect(await expire()).toEqual({ deleted: 50, failed: 0 });
  expect(await left(...ids)).toEqual([ids[0]]);
  expect(await expire()).toEqual({ deleted: 1, failed: 0 });
});
