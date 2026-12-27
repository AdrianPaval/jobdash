import { env } from "cloudflare:workers";
import { eq, inArray } from "drizzle-orm";
import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { beforeAll, expect, test } from "vitest";
import { childRows, insertCapped } from "./insert-capped";
import { testCore } from "./testing/index";

// Shaped like `cv` and `cv_skill`, which arrive with issue 1.7.
const list = sqliteTable("capped_list", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});
const listSkill = sqliteTable(
  "capped_list_skill",
  {
    listId: text("list_id")
      .notNull()
      .references(() => list.id, { onDelete: "cascade" }),
    skillId: integer("skill_id").notNull(),
  },
  ({ listId, skillId }) => [primaryKey({ columns: [listId, skillId] })],
);

beforeAll(async () => {
  await env.DB.batch([
    env.DB.prepare(
      "CREATE TABLE capped_list (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at INTEGER NOT NULL)",
    ),
    // No foreign key: an orphan row must show up in the test, not be refused by the database.
    env.DB.prepare(
      "CREATE TABLE capped_list_skill (list_id TEXT NOT NULL, skill_id INTEGER NOT NULL, PRIMARY KEY (list_id, skill_id))",
    ),
  ]);
});

const CAP = 5;

function world() {
  const { db, ids, clock } = testCore(env);
  const userId = ids.new();
  const createdAt = new Date(clock.now());
  const add = (id: string, skills: number[]) =>
    insertCapped(db, {
      table: list,
      row: { id, userId, createdAt },
      countWhere: eq(list.userId, userId),
      cap: CAP,
      children: [
        childRows(
          listSkill,
          skills.map((skillId) => ({ listId: id, skillId })),
        ),
      ],
    });
  const lists = () => db.select().from(list).where(eq(list.userId, userId));
  const skillsOf = async (...listIds: string[]) =>
    (await db.select().from(listSkill).where(inArray(listSkill.listId, listIds))).map(
      ({ listId, skillId }) => [listId, skillId],
    );
  return { ids, userId, createdAt, add, lists, skillsOf };
}

test("two parallel inserts into the last free slot: one wins, and the other writes nothing", async () => {
  const { ids, userId, createdAt, add, lists, skillsOf } = world();
  for (let slot = 1; slot < CAP; slot++) await add(ids.new(), []);

  const [first, second] = [ids.new(), ids.new()];
  const results = await Promise.all([add(first, [1, 2, 3]), add(second, [1, 2, 3])]);

  expect(results.filter(({ ok }) => ok)).toHaveLength(1);
  expect(results).toContainEqual({ ok: false, error: { code: "cap_reached" } });
  const winner = results[0].ok ? first : second;
  expect(await lists()).toHaveLength(5);
  expect(await lists()).toContainEqual({ id: winner, userId, createdAt });
  expect(await skillsOf(first, second)).toEqual([
    [winner, 1],
    [winner, 2],
    [winner, 3],
  ]);
});

test("at the cap, an ID that is already taken adds no children to the old row", async () => {
  const { ids, add, skillsOf } = world();
  const taken = ids.new();
  await add(taken, [1]);
  for (let slot = 2; slot <= CAP; slot++) await add(ids.new(), []);

  await expect(add(taken, [2])).rejects.toThrow();
  expect(await skillsOf(taken)).toEqual([[taken, 1]]);
});
