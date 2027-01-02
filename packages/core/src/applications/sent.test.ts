import { env } from "cloudflare:workers";
import { application } from "@jobdash/db/schema/application";
import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import {
  changeUser,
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

let companies = 0;

/** A user with a CV, in a world with these jobs. Two runs without a job close it. */
async function start(...titles: string[]) {
  const world = testCore(env);
  const companyName = `Tide Works ${++companies}`;
  const source = newSource();
  const postings = titles.map((title) => makePosting({ companyName, title }));
  await runSource(world, source, postings, { closeAfterMissedRuns: 2 });
  const jobs = await listAllJobs(world, { query: companyName });
  const jobId = (title: string) => jobs.find((job) => job.title === title)?.id ?? 0;
  const actor = await makeActor(world);
  const { applications, cv, jobs: catalog } = world.core.as(actor);
  const cvId = await makeCv(world, actor, { skills: ["docker"] });
  const close = async (title: string) => {
    for (let run = 0; run < 2; run++) {
      world.clock.advance(24 * 60 * 60 * 1000);
      await runSource(
        world,
        source,
        postings.filter((one) => one.title !== title),
        { closeAfterMissedRuns: 2 },
      );
    }
  };
  const save = async (title: string) => {
    const saved = await applications.save({ jobId: jobId(title) });
    if (!saved.ok) throw new Error(saved.error.code);
    return saved.value.id;
  };
  const send = async (title: string, sentWith: string | null = cvId) => {
    const sent = await applications.markSent({
      target: { jobId: jobId(title) },
      ...{ cvId: sentWith, sentOn: TODAY },
    });
    if (!sent.ok) throw new Error(sent.error.code);
    return sent.value.id;
  };
  const waiting = async () => {
    const list = await applications.applyNext();
    return list.ok ? list.value.waiting.map(({ job, external }) => (job ?? external).title) : [];
  };
  const get = async (id: string) => {
    const found = await applications.get({ id });
    if (!found.ok) throw new Error(found.error.code);
    return found.value;
  };
  /** How many applications, copies of CVs and events this user has. */
  const counts = () =>
    Promise.all(
      ["application", "cv_snapshot", "application_event"].map((table) =>
        env.DB.prepare(`SELECT count(*) AS n FROM ${table} WHERE user_id = ?`)
          .bind(actor.userId)
          .first<number>("n"),
      ),
    );
  return {
    ...{ world, actor, applications, cv, catalog, cvId, jobId },
    ...{ close, save, send, waiting, get, counts },
  };
}

test("a saved job that is sent leaves Apply next, and undoing it puts it back in its place", async () => {
  const { applications, save, waiting, get, counts, cvId } = await start("A", "B", "C");
  await save("A");
  const id = await save("B");
  await save("C");
  expect(await applications.markSent({ target: { id }, cvId, sentOn: "2026-06-12" })).toEqual({
    ok: true,
    value: { id },
  });
  expect(await waiting()).toEqual(["A", "C"]);
  expect(await get(id)).toMatchObject({
    status: "applied",
    history: [{ status: "applied", on: "2026-06-12" }],
    job: { title: "B" },
    cv: { name: "Demo CV", language: "en" },
  });
  const saved = await applications.saved();
  expect(saved).toMatchObject({
    value: { count: 2, sent: [{ id, status: "applied", since: "2026-06-12" }] },
  });

  expect(await applications.undoSent({ id })).toEqual(DONE);
  expect(await waiting()).toEqual(["A", "B", "C"]);
  expect(await counts()).toEqual([3, 0, 0]);
  expect(await get(id)).toMatchObject({
    status: "saved",
    history: [],
    cv: null,
    job: { title: "B" },
  });
  expect(await applications.undoSent({ id })).toEqual(refused("not_found"));
});

test("a job that was never saved is sent in one go, and waits at the end once that is undone", async () => {
  const { applications, save, send, waiting, counts } = await start("A", "B");
  await save("A");
  const id = await send("B");
  expect(await waiting()).toEqual(["A"]);
  expect(await counts()).toEqual([2, 1, 1]);
  await applications.undoSent({ id });
  expect(await waiting()).toEqual(["A", "B"]);
});

test("an unchanged CV is kept once, and stays until the last application lets it go", async () => {
  const { applications, send, counts, cv, cvId, get } = await start("A", "B", "C");
  const [first, second] = [await send("A"), await send("B")];
  expect(await counts()).toEqual([2, 1, 2]);
  await applications.undoSent({ id: first });
  expect(await counts()).toEqual([2, 1, 1]);
  expect((await get(second)).cv).toMatchObject({ name: "Demo CV" });

  await cv.update({ id: cvId, text: { summary: "Changed since" } });
  await send("C");
  expect(await counts()).toEqual([3, 2, 2]);
  await applications.undoSent({ id: second });
  expect(await counts()).toEqual([3, 1, 1]);
});

test("what happens to the CV later never reaches the copy", async () => {
  const { send, get, cv, cvId, counts } = await start("A");
  const id = await send("A");
  const { cv: before } = await get(id);
  const read = () =>
    env.DB.prepare(
      "SELECT content, skills, cv_name, template, content_hash FROM cv_snapshot JOIN application ON cv_snapshot.id = cv_snapshot_id WHERE application.id = ?",
    )
      .bind(id)
      .first();
  const kept = await read();
  await cv.update({
    ...{ id: cvId, name: "Renamed", template: "compact", setSkills: [] },
    text: { summary: "New words" },
  });
  expect(await read()).toEqual(kept);
  await cv.delete({ id: cvId });
  expect(await read()).toEqual(kept);
  expect((await get(id)).cv).toEqual({ ...before, cvId: null });
  expect(await counts()).toEqual([1, 1, 1]);
});

test("without a CV nothing is kept, and the application says so", async () => {
  const { send, get, counts } = await start("A");
  const id = await send("A", null);
  expect((await get(id)).cv).toBeNull();
  expect(await counts()).toEqual([1, 0, 1]);
});

test("at the cap nothing is written, also when two are sent at once, but a saved job can still go", async () => {
  const { world, actor, applications, save, send, jobId, counts, cvId } = await start(
    "A",
    "B",
    "C",
  );
  const saved = await save("A");
  for (let more = 0; more < 98; more++) await makeExternal(world, actor);
  const both = await Promise.all(
    ["B", "C"].map((title) =>
      applications.markSent({ target: { jobId: jobId(title) }, cvId, sentOn: TODAY }),
    ),
  );
  expect(both.filter(({ ok }) => ok)).toHaveLength(1);
  expect(both).toContainEqual(refused("cap_reached"));
  expect(await counts()).toEqual([100, 1, 1]);
  await send("A");
  expect(await counts()).toEqual([100, 1, 2]);
  expect(await applications.get({ id: saved })).toMatchObject({ ok: true });
});

test("sending twice, even at once, is once", async () => {
  const { applications, jobId, cvId, counts } = await start("A");
  const send = () => applications.markSent({ target: { jobId: jobId("A") }, cvId, sentOn: TODAY });
  const answers = await Promise.all([send(), send()]);
  expect(answers.filter(({ ok }) => ok)).toHaveLength(1);
  expect(await send()).toEqual(refused("already_sent"));
  expect(await counts()).toEqual([1, 1, 1]);
});

test("the day can be tomorrow in UTC, where it is today already, and no later", async () => {
  const { applications, save, cvId, counts } = await start("A");
  const target = { id: await save("A") };
  const send = (sentOn: string) => applications.markSent({ target, cvId, sentOn });
  expect(await send("2026-06-17")).toEqual(refused("invalid_input"));
  expect(await counts()).toEqual([1, 0, 0]);
  expect(await send("2026-06-16")).toMatchObject({ ok: true });
});

test("a CV that is gone, can't be read or isn't theirs writes nothing", async () => {
  const { world, applications, jobId, cvId, counts } = await start("A");
  const send = (sentWith: string) =>
    applications.markSent({ target: { jobId: jobId("A") }, cvId: sentWith, sentOn: TODAY });
  expect(await send("nobody's")).toEqual(refused("not_found"));
  const theirs = await makeCv(world, await makeActor(world));
  expect(await send(theirs)).toEqual(refused("not_found"));
  await env.DB.prepare("UPDATE cv SET content = '{}' WHERE id = ?").bind(cvId).run();
  expect(await send(cvId)).toEqual(refused("invalid_input"));
  expect(await counts()).toEqual([0, 0, 0]);
});

test("only an application with nothing but its sending can be undone", async () => {
  const { world, applications, send, counts } = await start("A");
  const id = await send("A");
  // As a move of issue #29 will leave it.
  await env.DB.prepare(
    "INSERT INTO application_event SELECT id || '-2', application_id, user_id, 'interviewing', happened_on, created_at + 1 FROM application_event WHERE application_id = ?",
  )
    .bind(id)
    .run();
  expect(await applications.undoSent({ id })).toEqual(refused("not_found"));
  await world.db.update(application).set({ status: "interviewing" }).where(eq(application.id, id));
  expect(await applications.undoSent({ id })).toEqual(refused("not_found"));
  expect(await counts()).toEqual([1, 1, 2]);
});

test("a job that closes stays readable on its application", async () => {
  const { send, get, close, catalog, jobId } = await start("A", "B");
  const id = await send("A");
  await close("A");
  const found = await get(id);
  expect(found.closedAt).toBeInstanceOf(Date);
  expect(await catalog.detail({ id: jobId("A") })).toMatchObject({
    value: { title: "A", descriptionHtml: "<p>We build boats.</p>" },
  });
});

test("a closed job that was saved can still be marked as sent, and one that wasn't can't", async () => {
  const { applications, save, close, cvId, jobId } = await start("A", "B");
  const id = await save("A");
  await close("A");
  expect(await applications.markSent({ target: { id }, cvId, sentOn: TODAY })).toMatchObject({
    ok: true,
  });
  await close("B");
  expect(
    await applications.markSent({ target: { jobId: jobId("B") }, cvId, sentOn: TODAY }),
  ).toEqual(refused("not_found"));
});

test("the list has what is going on: next steps first, then the longest wait", async () => {
  const { world, applications, actor, cvId } = await start();
  const sentOn = async (externalTitle: string, day: string, changes = {}) => {
    const id = await makeExternal(world, actor, { externalTitle });
    await applications.markSent({ target: { id }, cvId, sentOn: day });
    await world.db
      .update(application)
      .set({ externalTitle, ...changes })
      .where(eq(application.id, id));
  };
  await sentOn("Recent", "2026-06-14");
  await sentOn("Old", "2026-05-01");
  await sentOn("Planned later", "2026-06-10", { nextStepOn: "2026-06-20" });
  await sentOn("Planned soon", "2026-06-13", { nextStepOn: "2026-06-16" });
  await sentOn("Over", "2026-04-01", { status: "rejected" });
  await makeExternal(world, actor, { externalTitle: "Only saved" });
  await sentOn("Over later", "2026-04-01", { status: "withdrawn", statusSince: "2026-06-01" });
  const titles = async (view: "active" | "finished") => {
    const list = await applications.list({ view });
    expect(list).toMatchObject({ value: { counts: { active: 4, finished: 2 } } });
    return list.ok && list.value.sent.map(({ external }) => external?.title);
  };
  expect(await titles("finished")).toEqual(["Over later", "Over"]);
  expect(await titles("active")).toEqual(["Planned soon", "Planned later", "Old", "Recent"]);
});

test("Reset and the deletion of the account take the applications and the copies with them", async () => {
  const { world, actor, send, counts } = await start("A", "B");
  await send("A");
  expect(await world.core.as(actor).sandbox.reset({ lang: "en" })).toEqual(DONE);
  expect((await counts()).slice(1), "only those of the demo data").toEqual([2, 5]);
  await send("B", null);
  await changeUser(world, actor.userId, { role: "member" });
  const member = { ...actor, role: "member" } as const;
  const email = `${actor.userId}@example.com`;
  expect(await world.core.as(member).account.delete({ email })).toMatchObject({ ok: true });
  expect(await counts()).toEqual([0, 0, 0]);
});

test("the sent CV stays as it was when the CV changes, and when it is deleted", async () => {
  const { applications, cv, cvId, send } = await start("A", "B");
  await cv.update({ id: cvId, text: { fullName: "Ada Demo", summary: "Before." } });
  const id = await send("A");
  const before = await applications.sentCv({ id });
  expect(before).toMatchObject({
    ok: true,
    value: {
      application: { id, job: { title: "A" } },
      cv: {
        name: "Demo CV",
        content: { basics: { fullName: "Ada Demo" }, summary: "Before." },
        skills: [{ label: { en: "Docker" }, rank: null }],
        current: { id: cvId, name: "Demo CV" },
      },
    },
  });
  const removeSkills = before.ok ? before.value.cv.skills.map(({ skillId }) => skillId) : [];
  await cv.update({ id: cvId, name: "Renamed", text: { summary: "After." }, removeSkills });
  const asSent = before.ok && before.value.cv;
  expect(await applications.sentCv({ id })).toMatchObject({
    value: { cv: { ...asSent, current: { id: cvId, name: "Renamed" } } },
  });
  await cv.delete({ id: cvId });
  expect(await applications.sentCv({ id })).toMatchObject({
    value: { cv: { ...asSent, current: null } },
  });
  const without = await send("B", null);
  expect(await applications.sentCv({ id: without })).toEqual(refused("not_found"));
});

test("the CV sent can be changed to another or to none, and the days and the state stay", async () => {
  const { world, actor, applications, send, get, counts } = await start("A", "B");
  const id = await send("A");
  const shared = await send("B");
  const { history } = await get(id);
  await applications.move({ id, seen: history, to: "interviewing", on: TODAY });
  const before = await get(id);
  expect(await counts()).toEqual([2, 1, 3]);

  world.clock.advance(60_000);
  const other = await makeCv(world, actor, { name: "Other CV" });
  expect(await applications.changeSentCv({ id, cvId: other })).toEqual(DONE);
  const recordedAt = new Date(world.clock.now());
  const cv = { cvId: other, name: "Other CV", language: "en", recordedAt };
  expect(await get(id)).toEqual({ ...before, cv });
  // The first copy stays as long as the other application uses it.
  expect(await counts()).toEqual([2, 2, 3]);
  expect((await get(shared)).cv?.name).toBe("Demo CV");

  expect(await applications.changeSentCv({ id, cvId: null })).toEqual(DONE);
  expect(await get(id)).toEqual({ ...before, cv: null });
  expect(await counts()).toEqual([2, 1, 3]);
});

test("a CV can't be recorded for a job that is only saved, and one that is gone changes nothing", async () => {
  const { applications, save, send, get, counts, cvId } = await start("A", "B");
  const saved = await save("A");
  expect(await applications.changeSentCv({ id: saved, cvId })).toEqual(refused("not_found"));
  expect(await counts()).toEqual([1, 0, 0]);
  const id = await send("B");
  const before = await get(id);
  expect(await applications.changeSentCv({ id, cvId: "gone" })).toEqual(refused("not_found"));
  expect(await get(id)).toEqual(before);
});

test("notes are kept as they were typed, through being sent and back, and only spaces are none", async () => {
  const { applications, save, get, cvId } = await start("A");
  const id = await save("A");
  const notes = "  Ask about the workshop\nhttps://example.com ";
  expect(await applications.setNotes({ id, notes })).toEqual(DONE);
  await applications.markSent({ target: { id }, cvId, sentOn: TODAY });
  expect((await get(id)).notes).toBe(notes);
  await applications.undoSent({ id });
  expect((await get(id)).notes).toBe(notes);
  await applications.setNotes({ id, notes: " \n" });
  expect((await get(id)).notes).toBeNull();
});

test("a deleted application takes its history and its copy along, and the job can be saved again", async () => {
  const { applications, send, save, counts, waiting } = await start("A", "B");
  const id = await send("A");
  await send("B");
  expect(await applications.delete({ id })).toEqual(DONE);
  expect(await counts()).toEqual([1, 1, 1]);
  expect(await applications.delete({ id })).toEqual(refused("not_found"));
  const again = await save("A");
  expect(await waiting()).toEqual(["A"]);
  expect(await applications.delete({ id: again }), "only saved").toEqual(refused("not_found"));
});

test.each([
  ["notes", { notes: "Call first" }],
  ["a next step", { nextStep: { on: "2026-06-20", label: null } }],
])("a saved job with %s is removed only when the user was asked", async (_, has) => {
  const { applications, save, waiting } = await start("A");
  const id = await save("A");
  if ("notes" in has) await applications.setNotes({ id, notes: has.notes });
  else await applications.setNextStep({ id, nextStep: has.nextStep });
  expect(await applications.unsave({ id })).toEqual(refused("has_notes"));
  expect(await waiting()).toEqual(["A"]);
  expect(await applications.unsave({ id, isAsked: true })).toEqual({ ok: true, value: null });
  expect(await waiting()).toEqual([]);
});
