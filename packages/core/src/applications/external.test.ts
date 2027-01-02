import { env } from "cloudflare:workers";
import { expect, test } from "vitest";
import { externalChangesSchema, newExternalSchema } from "../schemas";
import {
  extractAllSkills,
  listAllJobs,
  makeActor,
  makeCv,
  makeExternal,
  makePosting,
  newSource,
  runSource,
  testCore,
} from "../testing/index";

const DONE = { ok: true, value: undefined };
const refused = (code: string) => ({ ok: false, error: { code } });
/** The test clock starts on this day. */
const TODAY = "2026-06-15";
const KEEPER = {
  title: "Lighthouse Keeper",
  company: "Velaria",
  url: "https://jobs.example/keeper",
};

async function start() {
  const world = testCore(env);
  const actor = await makeActor(world);
  const { applications } = world.core.as(actor);
  const add = async (values: Partial<Parameters<typeof applications.addExternal>[0]> = {}) => {
    const added = await applications.addExternal({ ...KEEPER, sent: null, ...values });
    if (!added.ok) throw new Error(added.error.code);
    return added.value.id;
  };
  const waiting = async () => {
    const list = await applications.applyNext();
    return list.ok ? list.value.waiting : [];
  };
  const titles = async () => (await waiting()).map(({ job, external }) => (job ?? external).title);
  const count = (table: string) =>
    env.DB.prepare(`SELECT count(*) AS n FROM ${table} WHERE user_id = ?`)
      .bind(actor.userId)
      .first<number>("n");
  return { world, actor, applications, add, waiting, titles, count };
}

test("a job needs a title and a company, and its link is a web address or nothing", () => {
  const isFine = (values: object) =>
    newExternalSchema.safeParse({ ...KEEPER, sent: null, ...values }).success &&
    externalChangesSchema.safeParse({ ...KEEPER, id: "x", ...values }).success;
  expect(isFine({})).toBe(true);
  expect(isFine({ url: null })).toBe(true);
  expect(isFine({ url: "http://jobs.example" })).toBe(true);
  for (const wrong of [
    { title: " " },
    { title: "x".repeat(201) },
    { company: undefined },
    { company: "" },
    { company: "x".repeat(201) },
    { url: "javascript:alert(1)" },
    { url: "data:text/html,hi" },
    { url: "ftp://jobs.example" },
    { url: "jobs.example" },
    { url: `https://jobs.example/${"x".repeat(2000)}` },
  ])
    expect(isFine(wrong), JSON.stringify(wrong).slice(0, 60)).toBe(false);
});

test("a job added by hand waits at the end of Apply next, without a match", async () => {
  const { add, waiting, titles } = await start();
  await add({ title: "First" });
  await add({ url: null });
  expect(await titles()).toEqual(["First", "Lighthouse Keeper"]);
  expect((await waiting())[1]).toMatchObject({
    job: null,
    closedAt: null,
    external: { ...KEEPER, url: null },
  });
});

test("a re-sort puts it after the jobs that have a match", async () => {
  const { world, actor, applications, add, titles } = await start();
  const companyName = "Tide Works by hand";
  const descriptionHtml = "<p>Docker, TypeScript and React</p>";
  await runSource(world, newSource(), [
    makePosting({ companyName, title: "Scored", descriptionHtml }),
  ]);
  await extractAllSkills(world);
  const [job] = await listAllJobs(world, { query: companyName });
  await makeCv(world, actor, { skills: ["docker"] });
  await add();
  await applications.save({ jobId: job?.id ?? 0 });
  expect(await titles()).toEqual(["Lighthouse Keeper", "Scored"]);
  expect(await applications.resortByMatch()).toMatchObject({ ok: true });
  expect(await titles()).toEqual(["Scored", "Lighthouse Keeper"]);
});

test("one added as sent has its day and its CV, and goes to Apply next once that is undone", async () => {
  const { world, actor, applications, add, titles } = await start();
  const cvId = await makeCv(world, actor, { name: "Workshop" });
  const id = await add({ sent: { cvId, sentOn: "2026-06-12" } });
  expect(await titles()).toEqual([]);
  expect(await applications.get({ id })).toMatchObject({
    value: {
      external: KEEPER,
      status: "applied",
      history: [{ status: "applied", on: "2026-06-12" }],
      cv: { cvId, name: "Workshop" },
    },
  });
  expect(await applications.undoSent({ id })).toEqual(DONE);
  expect(await titles()).toEqual(["Lighthouse Keeper"]);
});

test("what an application of ours does, an external one does too", async () => {
  const { applications, add, titles } = await start();
  const id = await add();
  expect(await applications.setNotes({ id, notes: "Ask about the stairs" })).toEqual(DONE);
  const sentOn = "2026-06-10";
  expect(await applications.markSent({ target: { id }, cvId: null, sentOn })).toMatchObject({
    ok: true,
  });
  const seen = [{ status: "applied" as const, on: sentOn }];
  expect(await applications.move({ id, seen, to: "rejected", on: TODAY })).toMatchObject({
    ok: true,
  });
  expect(await applications.list({ view: "finished" })).toMatchObject({
    value: { sent: [{ id, external: KEEPER, notes: "Ask about the stairs" }] },
  });
  expect(await applications.delete({ id })).toEqual(DONE);
  expect(await titles()).toEqual([]);
});

test("a day too late, or a CV that is gone, writes nothing", async () => {
  const { applications, count } = await start();
  const add = (sent: { cvId: string | null; sentOn: string }) =>
    applications.addExternal({ ...KEEPER, sent });
  expect(await add({ cvId: null, sentOn: "2026-06-17" })).toEqual(refused("invalid_input"));
  expect(await add({ cvId: "gone", sentOn: TODAY })).toEqual(refused("not_found"));
  expect(await count("application")).toBe(0);
});

test("at the cap nothing goes in, also when several arrive at once", async () => {
  const { world, actor, applications, count } = await start();
  const cvId = await makeCv(world, actor);
  for (let n = 0; n < 99; n++) await makeExternal(world, actor);
  const sent = { cvId, sentOn: TODAY };
  const answers = await Promise.all(
    [sent, null, sent, null].map((how) => applications.addExternal({ ...KEEPER, sent: how })),
  );
  expect(answers.filter(({ ok }) => ok)).toHaveLength(1);
  expect(answers.filter(({ ok }) => !ok)).toEqual(Array(3).fill(refused("cap_reached")));
  expect(await count("application")).toBe(100);
  expect(await count("cv_snapshot")).toBe(await count("application_event"));
});

test("its details can be changed, saved or sent, and those of a job of ours can't", async () => {
  const { world, applications, add, titles } = await start();
  const id = await add();
  const changed = { title: "Keeper", company: "Fiordo", url: null };
  expect(await applications.updateExternal({ id, ...changed })).toEqual(DONE);
  expect(await titles()).toEqual(["Keeper"]);
  await applications.markSent({ target: { id }, cvId: null, sentOn: TODAY });
  expect(await applications.updateExternal({ id, ...changed, title: "Head keeper" })).toEqual(DONE);
  expect(await applications.get({ id })).toMatchObject({
    value: { status: "applied", external: { ...changed, title: "Head keeper" } },
  });

  const companyName = "Tide Works of ours";
  await runSource(world, newSource(), [makePosting({ companyName, title: "Ours" })]);
  const [job] = await listAllJobs(world, { query: companyName });
  const ours = await applications.save({ jobId: job?.id ?? 0 });
  expect(
    await applications.updateExternal({ id: (ours.ok && ours.value.id) || "", ...changed }),
  ).toEqual(refused("not_found"));
  expect(await titles()).toEqual(["Ours"]);
});
