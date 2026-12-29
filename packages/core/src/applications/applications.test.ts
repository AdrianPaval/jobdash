import { env } from "cloudflare:workers";
import { expect, test } from "vitest";
import type { Actor, Role } from "../access/index";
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
  type TestCore,
} from "../testing/index";

const NOT_FOUND = { ok: false, error: { code: "not_found" } };
const CAP_REACHED = { ok: false, error: { code: "cap_reached" } };
const DAY = 24 * 60 * 60 * 1000;

let companies = 0;

/**
 * A user in a world with one job per text, named after its key. `list(…)` runs their source again
 * with only these: two runs without a job close it.
 */
async function worldOf(texts: Record<string, string>, role: Role = "member") {
  const world = testCore(env);
  const companyName = `Buoy Works ${++companies}`;
  const source = newSource();
  const postings = Object.entries(texts).map(([title, text]) =>
    makePosting({ companyName, title, descriptionHtml: `<p>${text}</p>` }),
  );
  const listed = async (...titles: string[]) => {
    const kept = postings.filter(({ title }) => titles.includes(title));
    for (let run = 0; run < 2; run++) {
      world.clock.advance(DAY);
      await runSource(world, source, kept, { closeAfterMissedRuns: 2 });
    }
  };
  await runSource(world, source, postings, { closeAfterMissedRuns: 2 });
  await extractAllSkills(world);
  const jobIds = new Map(
    (await listAllJobs(world, { query: companyName })).map(({ title, id }) => [title, id]),
  );
  const jobId = (title: string) => {
    const id = jobIds.get(title);
    if (!id) throw new Error(`No job is called ${title}`);
    return id;
  };
  return { world, listed, jobId, ...userOf(world, await makeActor(world, role), jobId) };
}

function userOf(world: TestCore, actor: Actor, jobId: (title: string) => number) {
  const { applications, jobs } = world.core.as(actor);
  const applyNext = async () => {
    const answer = await applications.applyNext();
    if (!answer.ok) throw new Error(answer.error.code);
    return answer.value;
  };
  const titles = (rows: Awaited<ReturnType<typeof applyNext>>["waiting"]) =>
    rows.map(({ job, external }) => job?.title ?? external?.title);
  const saved = async () => {
    const answer = await applications.saved();
    if (!answer.ok) throw new Error(answer.error.code);
    return answer.value;
  };
  const idOf = async (title: string) => {
    const { waiting, gone } = await applyNext();
    const row = [...waiting, ...gone].find(
      ({ job, external }) => (job?.title ?? external?.title) === title,
    );
    if (!row) throw new Error(`${title} isn't saved`);
    return row.id;
  };
  return {
    actor,
    applications,
    jobs,
    applyNext,
    saved,
    idOf,
    save: async (...wanted: string[]) => {
      for (const title of wanted)
        expect(await applications.save({ jobId: jobId(title) })).toMatchObject({ ok: true });
    },
    waiting: async () => titles((await applyNext()).waiting),
    gone: async () => titles((await applyNext()).gone),
    reorder: async (...wanted: string[]) =>
      applications.reorder({ ids: await Promise.all(wanted.map(idOf)) }),
  };
}

const FOUR = { A: "Bees", B: "Bees", C: "Bees", D: "Bees" };

test("saved jobs wait in the order they were saved, each with its place", async () => {
  const { save, waiting, saved, jobId } = await worldOf(FOUR);
  await save("B", "A", "C");
  expect(await waiting()).toEqual(["B", "A", "C"]);
  const { count, cap, jobs } = await saved();
  expect([count, cap]).toEqual([3, 1000]);
  expect(jobs.map((one) => [one.jobId, one.position])).toEqual([
    [jobId("B"), 1],
    [jobId("A"), 2],
    [jobId("C"), 3],
  ]);
});

test("saving a job twice, even at once, keeps one", async () => {
  const { applications, jobId, waiting } = await worldOf(FOUR);
  const answers = await Promise.all([1, 2, 3].map(() => applications.save({ jobId: jobId("A") })));
  expect(answers[0]).toMatchObject({ ok: true });
  expect(new Set(answers.map((answer) => JSON.stringify(answer))).size, "the same answer").toBe(1);
  expect(await waiting()).toEqual(["A"]);
});

test("a job that has closed, or never existed, can't be saved", async () => {
  const { applications, listed, jobId } = await worldOf(FOUR);
  await listed("B", "C", "D");
  expect(await applications.save({ jobId: jobId("A") })).toEqual(NOT_FOUND);
  expect(await applications.save({ jobId: 999_999_999 })).toEqual(NOT_FOUND);
});

test.each([
  { role: "user", cap: 100 },
  { role: "member", cap: 1000 },
] as const)("a $role keeps $cap at most, also when saves arrive at once", async ({ role, cap }) => {
  const { world, actor, applications, jobId, saved } = await worldOf(FOUR, role);
  // One of them closed: it isn't in the count, but it is one of the applications.
  await makeExternal(world, actor, { externalClosedOn: "2026-06-01" });
  await env.DB.prepare(
    `INSERT INTO application (id, user_id, external_title, external_company, status, sort_order, created_at, updated_at)
     SELECT ?1 || '-' || value, ?1, 'Filler', 'Fiordo', 'saved', value + 1, 0, 0
     FROM json_each(?2)`,
  )
    .bind(actor.userId, JSON.stringify(Array.from({ length: cap - 2 }, (_, index) => index + 1)))
    .run();
  const answers = await Promise.all(
    ["A", "B", "C", "D"].map((title) => applications.save({ jobId: jobId(title) })),
  );
  expect(answers.filter(({ ok }) => ok)).toHaveLength(1);
  expect(answers.filter(({ ok }) => !ok)).toEqual([CAP_REACHED, CAP_REACHED, CAP_REACHED]);
  expect(await saved()).toMatchObject({ count: cap - 1, cap });
});

test("a saved job that closes leaves the list, stays readable, and comes back to its place", async () => {
  const { save, waiting, gone, saved, reorder, listed, jobs, jobId, world } = await worldOf(FOUR);
  await save("A", "B", "C", "D");
  await listed("A", "C", "D");
  expect(await waiting()).toEqual(["A", "C", "D"]);
  expect(await gone()).toEqual(["B"]);
  const { count, jobs: kept } = await saved();
  expect(count).toBe(3);
  expect(kept.map(({ position }) => position)).toEqual([1, null, 2, 3]);
  expect(await jobs.detail({ id: jobId("B") })).toMatchObject({
    ok: true,
    value: { title: "B", closedAt: expect.any(Date) as Date, descriptionHtml: "<p>Bees</p>" },
  });
  const stranger = world.core.as(await makeActor(world, "member"));
  expect(await stranger.jobs.detail({ id: jobId("B") })).toEqual(NOT_FOUND);

  // The others change places around it, one of them past it.
  await reorder("D", "A", "C");
  expect(await waiting()).toEqual(["D", "A", "C"]);
  await listed("A", "B", "C", "D");
  expect(await waiting()).toEqual(["D", "B", "A", "C"]);
  expect(await gone()).toEqual([]);
  expect((await saved()).count).toBe(4);
});

test("an external job that has closed is in the group too", async () => {
  const { world, actor, waiting, gone, applyNext } = await worldOf(FOUR);
  await makeExternal(world, actor, { externalTitle: "Open" });
  await makeExternal(world, actor, { externalTitle: "Gone", externalClosedOn: "2026-06-01" });
  expect(await waiting()).toEqual(["Open"]);
  expect(await gone()).toEqual(["Gone"]);
  const [row] = (await applyNext()).gone;
  expect(row?.closedAt?.toISOString().slice(0, 10)).toBe("2026-06-01");
});

test("two neighbours change places, and saying it twice changes nothing", async () => {
  const { save, waiting, reorder } = await worldOf(FOUR);
  await save("A", "B", "C");
  for (let time = 0; time < 2; time++) {
    expect(await reorder("C", "B")).toEqual({ ok: true, value: undefined });
    expect(await waiting()).toEqual(["A", "C", "B"]);
  }
});

test("an order from another tab leaves a job that it doesn't know in its place", async () => {
  const { save, waiting, reorder } = await worldOf(FOUR);
  await save("A", "B", "C", "D");
  await reorder("C", "B", "A");
  expect(await waiting()).toEqual(["C", "B", "A", "D"]);
});

test("an order may name a job twice, or one that has been removed", async () => {
  const { save, waiting, idOf, applications } = await worldOf(FOUR);
  await save("A", "B", "C");
  const [a, b, c] = [await idOf("A"), await idOf("B"), await idOf("C")];
  await applications.unsave({ id: b });
  expect(await applications.reorder({ ids: [c, b, a, c] })).toMatchObject({ ok: true });
  expect(await waiting()).toEqual(["C", "A"]);
  expect(await applications.reorder({ ids: [b] })).toEqual(NOT_FOUND);
});

const SCORED = {
  Half: "Docker, Kubernetes, Python and Java",
  None: "Python, Java, React and Linux",
  Unknown: "Docker",
  Full: "Docker, Kubernetes and Terraform",
  AlsoFull: "Docker, Kubernetes and Terraform",
  Unread: "Bees",
};

test("re-sorting puts the best first and what has no match last, as they were, and can be undone", async () => {
  const { world, actor, applications, save, waiting, reorder } = await worldOf(SCORED);
  const cv = await makeCv(world, actor, { skills: ["docker", "kubernetes", "terraform"] });
  await save("Unread", "None", "AlsoFull");
  await makeExternal(world, actor, { externalTitle: "By hand" });
  await save("Unknown", "Half", "Full");
  const before = await waiting();
  const sorted = await applications.resortByMatch();
  // The two at 100% keep the user's own order between them.
  expect(await waiting()).toEqual([
    ...["AlsoFull", "Full", "Half", "None"],
    ...["Unread", "By hand", "Unknown"],
  ]);
  if (!sorted.ok) throw new Error(sorted.error.code);

  // Undo needs no CV.
  expect((await world.core.as(actor).cv.delete({ id: cv })).ok).toBe(true);
  expect(
    await world.core.as(actor).applications.reorder({ ids: sorted.value.previous }),
  ).toMatchObject({ ok: true });
  expect(await waiting()).toEqual(before);
  await reorder("None", "Unread");
  expect((await waiting()).slice(0, 2), "the arrows need none either").toEqual(["None", "Unread"]);
});

test("a re-sort leaves a closed job its place", async () => {
  const { world, actor, applications, save, waiting, listed } = await worldOf(SCORED);
  await makeCv(world, actor, { skills: ["docker", "kubernetes", "terraform"] });
  await save("None", "Half", "Full");
  await listed("None", "Full");
  await applications.resortByMatch();
  expect(await waiting()).toEqual(["Full", "None"]);
  await listed("None", "Half", "Full");
  expect(await waiting()).toEqual(["Full", "Half", "None"]);
});

test("without a CV that has skills, nothing is re-sorted or matched", async () => {
  const { world, actor, applications, save, waiting, applyNext } = await worldOf(SCORED);
  await save("None", "Full");
  const refused = { ok: false, error: { code: "no_match" } };
  expect(await applications.resortByMatch()).toEqual(refused);
  expect((await applyNext()).cv).toBeNull();
  await makeCv(world, actor);
  // A new request, because each one reads the CV once.
  const later = world.core.as(actor).applications;
  expect(await later.resortByMatch()).toEqual(refused);
  expect(await waiting()).toEqual(["None", "Full"]);
  const answer = await later.applyNext();
  if (!answer.ok) throw new Error(answer.error.code);
  expect(answer.value.cv).toMatchObject({ skillCount: 0 });
  expect(answer.value.waiting.map(({ job }) => job?.match)).toEqual([null, null]);
});

test("a saved job shows its match and its source", async () => {
  const { world, actor, save, applyNext } = await worldOf(SCORED);
  await makeCv(world, actor, { skills: ["docker", "kubernetes"] });
  await save("Half");
  const [row] = (await applyNext()).waiting;
  expect(row).toMatchObject({
    savedAt: new Date(world.clock.now()),
    closedAt: null,
    external: null,
    job: { title: "Half", match: { percent: 50, have: 2, of: 4 } },
  });
  expect(row?.job?.attribution.url).toMatch(/^https:\/\/source\.example/);
});

/** Removes a job and gives what its Undo needs. */
async function remove(
  user: Pick<ReturnType<typeof userOf>, "applications" | "idOf">,
  title: string,
) {
  const removed = await user.applications.unsave({ id: await user.idOf(title) });
  if (!removed.ok || !removed.value) throw new Error(`${title} can't come back`);
  return removed.value;
}

test("a removed job comes back to its place, with the day it was saved", async () => {
  const user = await worldOf(FOUR);
  const { world, applications, save, waiting, applyNext } = user;
  await save("A", "B", "C");
  const savedAt = (await applyNext()).waiting[1]?.savedAt;
  world.clock.advance(3 * DAY);
  const undo = await remove(user, "B");
  expect(await waiting()).toEqual(["A", "C"]);
  expect(await applications.save(undo)).toMatchObject({ ok: true });
  expect(await waiting()).toEqual(["A", "B", "C"]);
  expect((await applyNext()).waiting[1]?.savedAt).toEqual(savedAt);
});

test("a job that comes back to a place taken since goes before the new one, and both can move", async () => {
  const user = await worldOf(FOUR);
  const { applications, save, waiting, reorder } = user;
  await save("A", "B");
  const undo = await remove(user, "B");
  await save("C", "D");
  await applications.save(undo);
  expect(await waiting()).toEqual(["A", "B", "C", "D"]);
  await reorder("C", "B");
  expect(await waiting()).toEqual(["A", "C", "B", "D"]);
});

test("Undo brings back a closed job, and a day from the future becomes today", async () => {
  const user = await worldOf(FOUR);
  const { world, applications, save, listed, gone, applyNext } = user;
  await save("A");
  await listed("B", "C", "D");
  const { jobId, undo } = await remove(user, "A");
  expect(await gone()).toEqual([]);
  const savedAt = new Date(world.clock.now() + DAY);
  await applications.save({ jobId, undo: { sortOrder: undo?.sortOrder ?? 0, savedAt } });
  expect(await gone()).toEqual(["A"]);
  expect((await applyNext()).gone[0]?.savedAt).toEqual(new Date(world.clock.now()));
});

test("an external job is removed for good", async () => {
  const { world, actor, applications, waiting } = await worldOf(FOUR);
  const id = await makeExternal(world, actor);
  expect(await applications.unsave({ id })).toEqual({ ok: true, value: null });
  expect(await waiting()).toEqual([]);
  expect(await applications.unsave({ id })).toEqual(NOT_FOUND);
});

test("a job sent already isn't in Apply next, and can't be removed from it", async () => {
  const { actor, applications, save, waiting, saved, idOf } = await worldOf(FOUR);
  await save("A", "B");
  const id = await idOf("A");
  await env.DB.prepare(
    "UPDATE application SET status = 'applied', status_since = '2026-06-15' WHERE id = ? AND user_id = ?",
  )
    .bind(id, actor.userId)
    .run();
  expect(await waiting()).toEqual(["B"]);
  expect((await saved()).count).toBe(1);
  expect(await applications.unsave({ id })).toEqual(NOT_FOUND);
  expect(await applications.reorder({ ids: [id] })).toEqual(NOT_FOUND);
});

test("the applications of a deleted user go with them", async () => {
  const { actor, save } = await worldOf(FOUR);
  await save("A");
  await env.DB.prepare("DELETE FROM user WHERE id = ?").bind(actor.userId).run();
  const left = await env.DB.prepare("SELECT count(*) AS n FROM application WHERE user_id = ?")
    .bind(actor.userId)
    .first("n");
  expect(left).toBe(0);
});
