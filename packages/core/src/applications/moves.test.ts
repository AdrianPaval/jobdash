import { env } from "cloudflare:workers";
import { expect, test } from "vitest";
import { makeActor, makeExternal, testCore } from "../testing/index";
import type { SentStatus } from "./sent";

const DONE = { ok: true, value: undefined };
const refused = (code: string) => ({ ok: false, error: { code } });
const CALL = { on: "2026-06-20", label: "Technical interview, 15:00" };

/** An application sent on 1 June, in a world where it is 15 June, and moved on as `later` says. */
async function start(...later: [SentStatus, string][]) {
  const world = testCore(env);
  const actor = await makeActor(world);
  const { applications } = world.core.as(actor);
  const id = await makeExternal(world, actor);
  await applications.markSent({ target: { id }, cvId: null, sentOn: "2026-06-01" });
  const get = async () => {
    const found = await applications.get({ id });
    if (!found.ok) throw new Error(found.error.code);
    return found.value;
  };
  const stops = async () => (await get()).history.map(({ status, on }) => `${status} ${on}`);
  /** As from a tab that is up to date. */
  const move = async (to: SentStatus, on: string) =>
    applications.move({ id, seen: (await get()).history, to, on });
  for (const [to, on] of later) expect(await move(to, on)).toMatchObject({ ok: true });
  return { world, applications, id, get, stops, move, seen: (await get()).history };
}

test("a move adds a stop, and going back adds one more", async () => {
  const { get, stops, move } = await start();
  await move("interviewing", "2026-06-05");
  await move("offer", "2026-06-10");
  await move("interviewing", "2026-06-10");
  expect(await stops()).toEqual([
    "applied 2026-06-01",
    "interviewing 2026-06-05",
    "offer 2026-06-10",
    "interviewing 2026-06-10",
  ]);
  expect((await get()).status).toBe("interviewing");
});

test("the order holds when the clock of the server has gone back", async () => {
  const { world, move, stops } = await start(["interviewing", "2026-06-05"]);
  world.clock.advance(-60_000);
  await move("offer", "2026-06-06");
  expect((await stops()).at(-1)).toBe("offer 2026-06-06");
});

test.each<[string, SentStatus, string]>([
  ["to where it is", "interviewing", "2026-06-10"],
  ["before the last one", "offer", "2026-06-04"],
  ["in the future", "offer", "2026-06-17"],
])("a move %s is refused", async (_, to, on) => {
  const { move, stops } = await start(["interviewing", "2026-06-05"]);
  expect(await move(to, on)).toEqual(refused("invalid_input"));
  expect(await stops()).toHaveLength(2);
});

test("where it is tomorrow already, tomorrow is today", async () => {
  const { move } = await start();
  expect(await move("offer", "2026-06-16")).toMatchObject({ ok: true });
});

test("there is room for fifty moves", async () => {
  const { move, stops } = await start();
  for (let n = 1; n < 50; n++) await move(n % 2 ? "interviewing" : "applied", "2026-06-02");
  expect(await move("offer", "2026-06-02")).toEqual(refused("too_many_moves"));
  expect(await stops()).toHaveLength(50);
});

test.each(["rejected", "withdrawn"] as const)(
  "%s clears the next step, and Undo brings it back",
  async (to) => {
    const { applications, id, get, move } = await start(["interviewing", "2026-06-05"]);
    await applications.setNextStep({ id, nextStep: CALL });
    const before = await get();
    const moved = await move(to, "2026-06-15");
    expect(moved).toMatchObject({ value: { cleared: CALL } });
    expect(await get()).toMatchObject({ status: to, nextStep: null });
    expect(await applications.setNextStep({ id, nextStep: CALL })).toEqual(refused("changed"));

    if (!moved.ok) return;
    expect(await applications.undoMove({ id, ...moved.value })).toEqual(DONE);
    expect(await get()).toEqual(before);
    expect(await applications.undoMove({ id, ...moved.value })).toEqual(refused("changed"));
  },
);

test("a move between active states keeps the next step, and so does its Undo", async () => {
  const { applications, id, get, move } = await start();
  await applications.setNextStep({ id, nextStep: CALL });
  const moved = await move("interviewing", "2026-06-15");
  expect(moved).toMatchObject({ value: { cleared: null } });
  if (moved.ok) await applications.undoMove({ id, ...moved.value });
  expect(await get()).toMatchObject({ status: "applied", nextStep: CALL });
});

test("only the last move can be undone, and never the first sent", async () => {
  const { world, applications, id, get, stops, move } = await start();
  const first = await move("interviewing", "2026-06-05");
  await move("offer", "2026-06-10");
  if (!first.ok) throw new Error(first.error.code);
  expect(await applications.undoMove({ id, ...first.value })).toEqual(refused("changed"));
  const { results } = await world.db.$client
    .prepare("SELECT id FROM application_event WHERE application_id = ? ORDER BY created_at")
    .bind(id)
    .all<{ id: string }>();
  const { history: seen } = await get();
  await applications.editHistory({ id, seen, days: ["2026-06-01"] });
  for (const event of results)
    expect(await applications.undoMove({ id, eventId: event.id, cleared: null })).toMatchObject({
      ok: false,
    });
  expect(await stops()).toEqual(["applied 2026-06-01"]);
});

test("one save corrects days and drops several moves from the end", async () => {
  const { applications, id, seen, get, stops } = await start(
    ["interviewing", "2026-06-05"],
    ["offer", "2026-06-08"],
    ["rejected", "2026-06-10"],
  );
  const days = ["2026-05-30", "2026-06-03"];
  expect(await applications.editHistory({ id, seen, days })).toEqual(DONE);
  expect(await stops()).toEqual(["applied 2026-05-30", "interviewing 2026-06-03"]);
  expect((await get()).status).toBe("interviewing");
});

test("dropping moves down to a finished state clears the next step", async () => {
  const { applications, id, get } = await start(
    ["rejected", "2026-06-05"],
    ["interviewing", "2026-06-08"],
  );
  await applications.setNextStep({ id, nextStep: CALL });
  const { history: seen } = await get();
  await applications.editHistory({ id, seen, days: ["2026-06-01", "2026-06-05"] });
  expect(await get()).toMatchObject({ status: "rejected", nextStep: null });
});

test.each([
  ["out of order", ["2026-06-05", "2026-06-04"]],
  ["in the future", ["2026-06-01", "2026-06-17"]],
  ["more than there are", ["2026-06-01", "2026-06-02", "2026-06-03"]],
  ["none, so without the first sent", []],
])("days that are %s are refused", async (_, days) => {
  const { applications, id, seen, stops } = await start(["interviewing", "2026-06-05"]);
  expect(await applications.editHistory({ id, seen, days })).toMatchObject({ ok: false });
  expect(await stops()).toEqual(["applied 2026-06-01", "interviewing 2026-06-05"]);
});

test.each<[string, (w: Awaited<ReturnType<typeof start>>) => Promise<unknown>]>([
  ["moved on", ({ move }) => move("offer", "2026-06-08")],
  [
    "came back to the same state",
    async ({ move }) => {
      await move("offer", "2026-06-08");
      await move("interviewing", "2026-06-09");
    },
  ],
  [
    "had a day corrected",
    ({ applications, id, seen }) =>
      applications.editHistory({ id, seen, days: ["2026-06-01", "2026-06-06"] }),
  ],
  [
    "lost its last move",
    ({ applications, id, seen }) => applications.editHistory({ id, seen, days: ["2026-06-01"] }),
  ],
])("a tab from before it %s changes nothing", async (_, change) => {
  const world = await start(["interviewing", "2026-06-05"]);
  const { applications, id, seen, get } = world;
  await change(world);
  const before = await get();
  const edit = (days: string[]) => applications.editHistory({ id, seen, days });
  expect(await edit(["2026-05-30"])).toEqual(refused("changed"));
  expect(await edit(["2026-05-30", "2026-06-07"])).toEqual(refused("changed"));
  const move = await applications.move({ id, seen, to: "rejected", on: "2026-06-15" });
  expect(move).toEqual(refused("changed"));
  expect(await get()).toEqual(before);
});

test("of ten tabs that save at once, one goes through whole", async () => {
  const { applications, id, seen, stops, get } = await start(
    ["interviewing", "2026-06-05"],
    ["offer", "2026-06-08"],
  );
  const wanted = Array.from({ length: 10 }, (_, n) =>
    Array.from({ length: (n % 3) + 1 }, () => `2026-05-${10 + n}`),
  );
  const answers = await Promise.all(
    wanted.map((days) => applications.editHistory({ id, seen, days })),
  );
  expect(answers.filter(({ ok }) => ok)).toHaveLength(1);
  const days = wanted[answers.findIndex(({ ok }) => ok)] ?? [];
  const states = ["applied", "interviewing", "offer"];
  expect(await stops()).toEqual(days.map((day, index) => `${states[index]} ${day}`));
  expect((await get()).status).toBe(states[days.length - 1]);
});

test("of two moves at once, one goes in", async () => {
  const { applications, id, seen, stops } = await start();
  const answers = await Promise.all(
    (["offer", "rejected"] as const).map((to) =>
      applications.move({ id, seen, to, on: "2026-06-15" }),
    ),
  );
  expect(answers.filter(({ ok }) => ok)).toHaveLength(1);
  expect(await stops()).toHaveLength(2);
});

test("a next step is replaced and cleared, and says what was there", async () => {
  const { applications, id, get } = await start();
  const set = (nextStep: typeof CALL | null) => applications.setNextStep({ id, nextStep });
  expect(await set(CALL)).toEqual({ ok: true, value: { previous: null } });
  expect((await get()).nextStep).toEqual(CALL);
  expect(await set(null)).toEqual({ ok: true, value: { previous: CALL } });
  expect((await get()).nextStep).toBeNull();
});
