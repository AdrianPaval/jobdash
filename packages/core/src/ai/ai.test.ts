import { env } from "cloudflare:workers";
import { aiUsage } from "@jobdash/db/schema/ai";
import { appSetting } from "@jobdash/db/schema/settings";
import { asc, eq, gte, like } from "drizzle-orm";
import { expect, test } from "vitest";
import { z } from "zod";
import type { Actor } from "../access/index";
import { makeActor, makeOwner, mockModels, testCore, type MockAnswer } from "../testing/index";
import { generate, type AiTask } from "./generate";
import { EXTRACTION_TASK, release, reserve, settle, type Payer } from "./ledger";
import { AI_MODELS, costOf } from "./models";
import type { AiCaps } from "./schemas";

const DAY = 24 * 60 * 60_000;
const MODEL = "claude-haiku-5-5";
const WIDE: AiCaps = {
  ...{ globalMonth: 100, extractionDay: 100, guestDay: 100, guestMonth: 100 },
  ...{ memberDay: 100, memberMonth: 100, guestPool: 100 },
};
const TASK: AiTask<z.ZodObject<{ skills: z.ZodArray<z.ZodString> }>> = {
  ...{ name: "test.task", version: 1, model: MODEL, maxOutputTokens: 1000 },
  instructions: "List the skills.",
  schema: z.object({ skills: z.array(z.string()) }),
};
const GOOD: MockAnswer = { object: { skills: ["React"] } };
/** 1,000 tokens in and 200 out: 1000 x 0.1 + 200 x 0.5 micros. */
const GOOD_COST = 200;

let year = 2030;
/** In a year of its own, because the limits count everybody's calls in the test's database. */
async function start(caps: Partial<AiCaps> = {}, answers: MockAnswer[] = []) {
  const now = new Date(Date.UTC(++year, 5, 15, 10));
  const { models, prompts } = mockModels(answers);
  const world = testCore(env, { now, models });
  const { ai } = world.core.as(await makeOwner(world)).admin;
  await ai.setOn({ isOn: true });
  await ai.setCaps({ ...WIDE, ...caps });
  const take = (payer: Payer, dollars: number, { task = "test.task", id = world.ids.new() } = {}) =>
    reserve(world, { id, payer, task, model: MODEL, costMicros: dollars * 1_000_000 });
  const rows = () =>
    world.db
      .select()
      .from(aiUsage)
      .where(gte(aiUsage.createdAt, new Date(now.getTime() - 60 * DAY)))
      .orderBy(asc(aiUsage.id));
  const spent = async () => {
    const overview = await ai.overview();
    if (!overview.ok) throw new Error(overview.error.code);
    return overview.value.spent;
  };
  return { ...world, ai, prompts, take, rows, spent };
}
const refusedBy = (code: string) => ({ ok: false, error: { code } });
const TAKEN = { ok: true, value: { isNew: true } };

test("AI is off until the owner switches it on, with the limits of the ADRs", async () => {
  const world = testCore(env, { now: new Date("2029-01-01"), models: mockModels([GOOD]).models });
  await world.db.delete(appSetting).where(like(appSetting.key, "ai_%"));
  const { ai } = world.core.as(await makeOwner(world)).admin;
  expect(await ai.overview()).toEqual({
    ok: true,
    value: {
      isOn: false,
      caps: {
        ...{ globalMonth: 10, extractionDay: 0.25, guestPool: 3 },
        ...{ guestDay: 0.2, guestMonth: 1, memberDay: 1, memberMonth: 5 },
      },
      spent: { month: 0, extractionDay: 0, guestPool: 0 },
    },
  });
  expect(await world.core.system().ai.generate(TASK, "React")).toEqual(refusedBy("ai_off"));
});

test("saving the limits doesn't switch AI back on", async () => {
  const { ai, take } = await start();
  await ai.setOn({ isOn: false });
  await ai.setCaps(WIDE);
  expect(await take("system", 0.01)).toEqual(refusedBy("ai_off"));
});

test("each limit refuses the call that would pass it, and says which it is", async () => {
  const world = await start({
    ...{ extractionDay: 0.25, guestDay: 0.2, guestMonth: 0.5, guestPool: 0.6 },
    ...{ memberDay: 1, memberMonth: 1.5, globalMonth: 3 },
  });
  const { take, clock } = world;
  const [guest, other] = [await makeActor(world), await makeActor(world)];
  const member = await makeActor(world, "member");

  const task = EXTRACTION_TASK;
  expect(await take("system", 0.25, { task })).toEqual(TAKEN);
  expect(await take("system", 0.01, { task })).toEqual(refusedBy("task_cap"));

  expect(await take(guest, 0.2)).toEqual(TAKEN);
  expect(await take(guest, 0.01)).toEqual(refusedBy("day_cap"));
  clock.advance(DAY);
  expect(await take(guest, 0.2)).toEqual(TAKEN);
  clock.advance(DAY);
  expect(await take(guest, 0.11)).toEqual(refusedBy("month_cap"));
  expect(await take(other, 0.2)).toEqual(TAKEN);
  clock.advance(DAY);
  expect(await take(other, 0.01)).toEqual(refusedBy("guest_pool"));

  expect(await take(member, 1)).toEqual(TAKEN);
  expect(await take(member, 0.01)).toEqual(refusedBy("day_cap"));

  // Spent so far: 0.25 + 0.6 + 1. The owner has the widest limit only.
  const owner = await makeOwner(world);
  expect(await take(owner, 1.15)).toEqual(TAKEN);
  expect(await take(owner, 0.01)).toEqual(refusedBy("global_cap"));
  // A new month, and a guest's 30 days aren't over yet.
  clock.advance(20 * DAY);
  expect(await take(owner, 3)).toEqual(TAKEN);
});

test("calls at the same time can't pass a limit together", async () => {
  const { take, rows } = await start({ globalMonth: 1 });
  const answers = await Promise.all([1, 2, 3, 4, 5].map(() => take("system", 0.3)));
  expect(answers.filter(({ ok }) => ok)).toHaveLength(3);
  expect(await rows()).toHaveLength(3);
});

test("a repeated step finds its reservation again, and settles it once", async () => {
  const world = await start({ globalMonth: 1 });
  const { take, rows, spent } = world;
  const id = world.ids.new();
  expect(await take("system", 0.9, { id })).toEqual(TAKEN);
  // Although a second one wouldn't fit.
  expect(await take("system", 0.9, { id })).toEqual({ ok: true, value: { isNew: false } });
  const tokens = { input: 1_000_000, output: 200_000 };
  await settle(world, id, { model: MODEL, tokens, isBatch: true });
  await settle(world, id, null);
  await release(world, id);
  // Half of 0.10 + 0.10 dollars, as it is a batch.
  expect(await rows()).toMatchObject([
    { status: "settled", actualCostMicros: 100_000, inputTokens: 1_000_000, outputTokens: 200_000 },
  ]);
  expect(await spent()).toMatchObject({ month: 0.1 });
});

test("an answer is settled at its real cost, which makes room for the next call", async () => {
  const { core, rows, spent } = await start({}, [GOOD]);
  expect(await core.system().ai.generate(TASK, "We use React.")).toEqual({
    ok: true,
    value: { skills: ["React"] },
  });
  const [row] = await rows();
  expect(row).toMatchObject({
    ...{ userId: null, payer: "system", task: "test.task", provider: "anthropic", model: MODEL },
    ...{ status: "settled", actualCostMicros: GOOD_COST, inputTokens: 1000, outputTokens: 200 },
  });
  // At least the longest answer: 1,000 tokens at 0.5 micros.
  expect(row?.estCostMicros).toBeGreaterThan(500);
  expect(await spent()).toMatchObject({ month: GOOD_COST / 1_000_000 });
});

test("an answer that doesn't fit is asked for once more, and both are paid", async () => {
  const wrong: MockAnswer = { object: { skills: "React" } };
  const { core, rows, prompts } = await start({}, [wrong, GOOD, { text: "Sure!" }, wrong, GOOD]);
  const { ai } = core.system();
  expect(await ai.generate(TASK, "React")).toMatchObject({ ok: true });
  expect(await ai.generate(TASK, "React")).toEqual(refusedBy("invalid_output"));
  expect(prompts).toHaveLength(4);
  const settled = { status: "settled", actualCostMicros: GOOD_COST };
  expect(await rows()).toMatchObject([settled, settled, settled, settled]);
});

test("a refused call costs nothing, and one that got lost counts in full", async () => {
  const { core, rows } = await start({}, [
    { status: 429 },
    { status: 401 },
    "no answer",
    { status: 500 },
  ]);
  const { ai } = core.system();
  for (let call = 1; call <= 4; call++)
    expect(await ai.generate(TASK, "React")).toEqual(refusedBy("provider_down"));
  const all = await rows();
  expect(all.map(({ status }) => status).sort()).toEqual([
    "released",
    "released",
    "settled",
    "settled",
  ]);
  for (const { status, estCostMicros, actualCostMicros } of all)
    expect(actualCostMicros).toBe(status === "settled" ? estCostMicros : null);
});

test("no call is made once a limit is reached, nor for the second try", async () => {
  const { core, prompts, ai } = await start({ globalMonth: 0 }, [{ text: "no" }, GOOD]);
  expect(await core.system().ai.generate(TASK, "React")).toEqual(refusedBy("global_cap"));
  expect(prompts).toEqual([]);
  // Room for one try of a task whose answer can be long: 1 cent is 20,000 tokens.
  await ai.setCaps({ ...WIDE, globalMonth: 0.01 });
  const long = { ...TASK, maxOutputTokens: 19_700 };
  expect(await core.system().ai.generate(long, "React")).toEqual(refusedBy("global_cap"));
  expect(prompts).toHaveLength(1);
});

test("a user's calls show in the owner's list, and still count once the account is gone", async () => {
  const world = await start({}, [GOOD, GOOD]);
  const actor: Actor = await makeActor(world);
  const { users } = world.core.as(await makeOwner(world)).admin;
  const spending = async () => {
    const list = await users.list();
    return list.ok && list.value.find(({ id }) => id === actor.userId)?.aiSpending;
  };
  expect(await generate(world, actor, TASK, "React")).toMatchObject({ ok: true });
  world.clock.advance(DAY);
  expect(await spending()).toEqual({ day: 0, month: 0.0002 });
  expect(await generate(world, actor, TASK, "React")).toMatchObject({ ok: true });
  expect(await spending()).toEqual({ day: 0.0002, month: 0.0004 });

  await users.delete({ id: actor.userId });
  expect(await world.spent()).toMatchObject({ month: 0.0004, guestPool: 0.0004 });
  expect(await world.db.select().from(aiUsage).where(eq(aiUsage.userId, actor.userId))).toEqual([]);
});

test("every model has a price, and OpenAI keeps nothing", () => {
  for (const [name, { provider, options }] of Object.entries(AI_MODELS)) {
    expect(costOf(name as keyof typeof AI_MODELS, { input: 1, output: 1 })).toBeGreaterThan(0);
    if (provider === "openai") expect(options).toMatchObject({ openai: { store: false } });
  }
  expect(costOf(MODEL, { input: 2_000_000, output: 1_000_000 })).toBe(700_000);
});
