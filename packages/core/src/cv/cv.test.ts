import { env } from "cloudflare:workers";
import { cv } from "@jobdash/db/schema/cv";
import { eq } from "drizzle-orm";
import { expect, test, vi } from "vitest";
import type { Role } from "../access/index";
import {
  makeActor,
  makeCv,
  makeOwner,
  roleId,
  skillIds,
  testCore,
  type TestCore,
} from "../testing/index";
import { cvCompleteness } from "./completeness";
import { parseCvContent } from "./content";
import { exportCvs } from "./export";
import { cvChangesSchema } from "./schemas";

const NOT_FOUND = { ok: false, error: { code: "not_found" } };
const INVALID = { ok: false, error: { code: "invalid_input" } };
const MINUTE = 60_000;

async function signedIn(role: Role = "member") {
  const world = testCore(env);
  const actor = await actorOf(world, role);
  const { cv: cvs } = world.core.as(actor);
  const list = async () => {
    const answer = await cvs.list();
    if (!answer.ok) throw new Error(answer.error.code);
    return answer.value.cvs;
  };
  const get = async (id: string) => {
    const answer = await cvs.get({ id });
    if (!answer.ok) throw new Error(answer.error.code);
    return answer.value;
  };
  return { world, actor, cvs, list, get };
}

const actorOf = (world: TestCore, role: Role) =>
  role === "admin" ? makeOwner(world) : makeActor(world, role);

/** The printed document, as it is stored. */
async function contentOf({ db }: TestCore, id: string) {
  const [row] = await db.select().from(cv).where(eq(cv.id, id));
  if (!row) throw new Error("No such CV");
  const parsed = parseCvContent(row.content, row.contentSchemaVersion);
  if (!parsed.ok) throw new Error(parsed.issue.reason);
  return parsed.content;
}
const headlineOf = async (world: TestCore, id: string) =>
  (await contentOf(world, id)).basics.headline;

test("the first CV becomes active, and the next ones don't", async () => {
  const { cvs, list } = await signedIn();
  const first = await cvs.create({ name: "First", language: "en", targetRoleId: null });
  expect(first).toMatchObject({ ok: true, value: { isActive: true } });
  const second = await cvs.create({ name: "Second", language: "en", targetRoleId: null });
  expect(second).toMatchObject({ ok: true, value: { isActive: false } });
  expect((await list()).map(({ name, isActive }) => [name, isActive])).toEqual([
    ["First", true],
    ["Second", false],
  ]);
});

test("a CV keeps the scope toggles its user chose before it", async () => {
  const { world, actor } = await signedIn();
  const { account } = world.core.as(actor);
  await account.saveScope({ remote: false, italy: true });
  await makeCv(world, actor);
  expect(await account.scope()).toEqual({ ok: true, value: { remote: false, italy: true } });
});

test("a CV made by the form is a whole document that only lacks a name and a contact", async () => {
  const { world, cvs } = await signedIn();
  const made = await cvs.create({
    name: "",
    language: "it",
    targetRoleId: await roleId(world, "front-end-developer"),
  });
  if (!made.ok) throw new Error(made.error.code);
  const content = await contentOf(world, made.value.id);
  expect(cvCompleteness(content)).toEqual(["basics.fullName", "basics.contact"]);
  expect(content.privacyConsent).toBe(true);
  expect(await cvs.get({ id: made.value.id })).toMatchObject({
    value: { name: "Sviluppatore front-end · IT" },
  });
});

test("a CV without a name or a role is called after its language", async () => {
  const { cvs, list } = await signedIn();
  await cvs.create({ name: "", language: "en", targetRoleId: null });
  expect(await list()).toMatchObject([{ name: "CV · EN", role: null, skillCount: 0 }]);
});

test("the headline follows the role and the language until it is edited", async () => {
  const { world, actor, cvs } = await signedIn();
  const id = await makeCv(world, actor);
  const [frontEnd, dataEngineer] = [
    await roleId(world, "front-end-developer"),
    await roleId(world, "data-analyst"),
  ];
  expect(await headlineOf(world, id)).toBeNull();
  await cvs.update({ id, targetRoleId: frontEnd });
  expect(await headlineOf(world, id)).toBe("Front-end Developer");
  await cvs.update({ id, language: "it" });
  expect(await headlineOf(world, id)).toBe("Sviluppatore front-end");
  await cvs.update({ id, targetRoleId: null });
  expect(await headlineOf(world, id)).toBeNull();

  await cvs.update({ id, targetRoleId: frontEnd });
  const content = await contentOf(world, id);
  content.basics.headline = "Costruisco interfacce";
  await world.db
    .update(cv)
    .set({ content: JSON.stringify(content) })
    .where(eq(cv.id, id));
  await cvs.update({ id, targetRoleId: dataEngineer, language: "en" });
  expect(await headlineOf(world, id)).toBe("Costruisco interfacce");
});

test("a role and a language changed at the same moment both count", async () => {
  const { world, actor, cvs } = await signedIn();
  const id = await makeCv(world, actor);
  const targetRoleId = await roleId(world, "front-end-developer");
  await Promise.all([cvs.update({ id, targetRoleId }), cvs.update({ id, language: "it" })]);
  expect(await headlineOf(world, id)).toBe("Sviluppatore front-end");
});

test("a CV whose content doesn't fit can still change its skills and settings, and loses nothing", async () => {
  const { world, actor, cvs, get } = await signedIn();
  const id = await makeCv(world, actor);
  await world.db.update(cv).set({ content: "{oops" }).where(eq(cv.id, id));
  const [react = 0] = await skillIds(world, "react");
  const answer = await cvs.update({
    id,
    language: "it",
    setSkills: [{ skillId: react, years: 2, level: null }],
  });
  expect(answer.ok).toBe(true);
  expect(await get(id)).toMatchObject({ language: "it", skills: [{ skillId: react }] });
  const [row] = await world.db.select().from(cv).where(eq(cv.id, id));
  expect(row?.content).toBe("{oops");
});

test("a CV that can't be read comes with all that is stored, and we are told without its text", async () => {
  const log = vi.spyOn(console, "error").mockReturnValue();
  const { world, actor, cvs, get } = await signedIn();
  const [id, whole] = [await makeCv(world, actor), await makeCv(world, actor)];
  const content = { ...(await contentOf(world, id)), summary: "x".repeat(1201) };
  const stored = JSON.stringify(content);
  await world.db.update(cv).set({ content: stored }).where(eq(cv.id, id));
  const all = await cvs.listWhole();
  expect(all.ok && all.value).toHaveLength(2);
  expect(all.ok && all.value.find((one) => one.id === id)).toMatchObject({
    content: null,
    damaged: { reason: "tooLong" },
  });
  expect(await get(id)).toMatchObject({
    content: null,
    damaged: { stored, path: ["summary"], reason: "tooLong", max: 1200 },
  });
  expect(log.mock.calls).toEqual([["The content of a CV doesn't fit: summary (tooLong)"]]);
  expect(await get(whole)).not.toHaveProperty("damaged");
  log.mockRestore();
});

test("what is typed on the page is saved field by field, trimmed, and leaves the rest alone", async () => {
  const { world, actor, cvs, get } = await signedIn();
  const id = await makeCv(world, actor, { skills: ["react"] });
  const before = await get(id);
  const text = { fullName: " Alex Rossi ", email: "alex@example.com", city: "Torino" };
  expect(await cvs.update({ id, text })).toEqual({ ok: true, value: {} });
  await cvs.update({ id, text: { summary: "Builds boats.\nAnd apps.", email: null } });
  const after = await get(id);
  expect(after.content).toEqual({
    ...before.content,
    basics: {
      fullName: "Alex Rossi",
      headline: null,
      email: null,
      phone: null,
      location: { city: "Torino", country: null },
      links: [],
    },
    summary: "Builds boats.\nAnd apps.",
  });
  expect({ ...after, content: before.content, updatedAt: before.updatedAt }).toEqual(before);

  await cvs.update({ id, name: "Renamed", removeSkills: [before.skills[0]?.skillId ?? 0] });
  expect(await get(id)).toMatchObject({ skills: [], content: after.content });
});

test("a CV from the first form opens with its skills and its headline", async () => {
  const { world, cvs, get } = await signedIn();
  const targetRoleId = await roleId(world, "front-end-developer");
  const made = await cvs.create({ name: "", language: "en", targetRoleId });
  if (!made.ok) throw new Error(made.error.code);
  const { id } = made.value;
  const [react = 0] = await skillIds(world, "react");
  await cvs.update({ id, setSkills: [{ skillId: react, years: 4, level: null }] });
  expect(await get(id)).toMatchObject({
    content: { basics: { headline: "Front-end Developer", fullName: null }, experience: [] },
    skills: [{ skillId: react, years: 4 }],
  });
});

// ADR 0026, "Hard limits".
test.each([
  ["fullName", 100],
  ["headline", 120],
  ["phone", 40],
  ["city", 100],
  ["summary", 1200],
] as const)("%s holds %d characters, and one more is refused", (field, max) => {
  const changes = (length: number) => ({ id: "cv-1", text: { [field]: "x".repeat(length) } });
  expect(cvChangesSchema.safeParse(changes(max)).success).toBe(true);
  expect(cvChangesSchema.safeParse(changes(max + 1)).success).toBe(false);
});

test("an email address has to be one, or be taken away", () => {
  const isTaken = (email: string | null) =>
    cvChangesSchema.safeParse({ id: "cv-1", text: { email } }).success;
  expect(["alex@example.com", " alex@example.com ", "", null].map(isTaken)).toEqual([
    true,
    true,
    true,
    true,
  ]);
  expect(["alex", "alex@", "alex@example"].map(isTaken)).toEqual([false, false, false]);
});

const JOB = {
  id: "job-01",
  role: "Developer",
  organisation: "Fiordo (demo)",
  location: null,
  start: "2021-04",
  end: null,
  description: null,
  highlights: ["Shipped the first boat"],
};

test("jobs are saved together, in their order, and keep the tags that an older page doesn't send", async () => {
  const { world, actor, cvs, get } = await signedIn();
  const id = await makeCv(world, actor, { skills: ["react"] });
  const [react = 0] = await skillIds(world, "react");
  const second = { ...JOB, id: "job-02", role: null, start: null, highlights: [] };
  await cvs.update({ id, text: { fullName: "Alex Rossi", experience: [JOB, second] } });
  const content = await contentOf(world, id);
  expect(content.experience).toEqual([
    { ...JOB, skillIds: [] },
    { ...second, skillIds: [] },
  ]);
  const tagged = { ...JOB, skillIds: [react] };
  await cvs.update({ id, text: { experience: [tagged, second] } });

  await cvs.update({ id, text: { experience: [second, { ...JOB, role: "Lead" }] } });
  expect((await get(id)).content).toMatchObject({
    basics: { fullName: "Alex Rossi" },
    experience: [
      { id: "job-02", skillIds: [] },
      { id: "job-01", role: "Lead", skillIds: [react] },
    ],
  });
  await cvs.update({ id, text: { experience: [] } });
  expect((await get(id)).content?.experience).toEqual([]);
});

// ADR 0026, "Hard limits".
test.each([
  ["a role of 121 characters", { role: "x".repeat(121) }],
  ["an organisation of 121 characters", { organisation: "x".repeat(121) }],
  ["a place of 101 characters", { location: "x".repeat(101) }],
  ["a description of 1,501 characters", { description: "x".repeat(1501) }],
  ["nine highlights", { highlights: Array<string>(9).fill("Shipped") }],
  ["a highlight of 301 characters", { highlights: ["x".repeat(301)] }],
  ["a date that is no month", { start: "2021-13" }],
  ["an end before its start", { end: "2020" }],
])("a job with %s is refused", (_, changes) => {
  const isTaken = (jobs: object[]) =>
    cvChangesSchema.safeParse({ id: "cv-1", text: { experience: jobs } }).success;
  expect(isTaken([JOB])).toBe(true);
  expect(isTaken([{ ...JOB, ...changes }])).toBe(false);
});

test("a CV holds 20 jobs, each with its own ID", () => {
  const jobs = (count: number) =>
    Array.from({ length: count }, (_, index) => ({ ...JOB, id: `job-${index + 10}` }));
  const isTaken = (experience: object[]) =>
    cvChangesSchema.safeParse({ id: "cv-1", text: { experience } }).success;
  expect([jobs(20), jobs(21), [JOB, JOB]].map(isTaken)).toEqual([true, false, false]);
});

const PROJECT = {
  id: "project-01",
  name: "Tide tables",
  role: "Author",
  url: "https://tides.example",
  start: "2020",
  end: "2021-06",
  description: "Shows when to sail.",
  highlights: ["Used by two harbours"],
};
const LISTS = {
  links: [{ id: "link-01", label: "Site", url: "https://alex.example" }],
  projects: [PROJECT],
  education: [
    {
      ...{ id: "school-01", qualification: "BSc Computer Science", institution: "Fiordo" },
      ...{ start: "2014", end: "2018", notes: null },
    },
  ],
  certifications: [
    { id: "cert-01", name: "Skipper", issuer: "Harbour school", issued: "2019-05", url: null },
  ],
};

test("projects, education, certifications and links are saved, each list on its own", async () => {
  const { world, actor, cvs, get } = await signedIn();
  const id = await makeCv(world, actor);
  await cvs.update({ id, text: { fullName: "Alex Rossi", experience: [JOB] } });
  const { links, ...sections } = LISTS;
  for (const [name, list] of Object.entries(LISTS))
    expect(await cvs.update({ id, text: { [name]: list } })).toEqual({ ok: true, value: {} });
  const read = async () => (await get(id)).content;
  expect(await read()).toMatchObject({
    basics: { fullName: "Alex Rossi", links },
    ...sections,
    experience: [JOB],
    privacyConsent: false,
  });
  await cvs.update({ id, text: { privacyConsent: true, education: [] } });
  expect(await read()).toMatchObject({
    basics: { links },
    projects: [PROJECT],
    education: [],
    privacyConsent: true,
  });
});

test("a project keeps the tags that an older page doesn't send", async () => {
  const { world, actor, cvs, get } = await signedIn();
  const id = await makeCv(world, actor);
  const [react = 0] = await skillIds(world, "react");
  await cvs.update({ id, text: { projects: [{ ...PROJECT, skillIds: [react] }] } });
  await cvs.update({ id, text: { projects: [{ ...PROJECT, name: "Tides" }] } });
  expect((await get(id)).content?.projects).toEqual([
    { ...PROJECT, name: "Tides", skillIds: [react] },
  ]);
});

/** A CV with React, used for 4 years, and one job. */
async function withJob() {
  const signed = await signedIn();
  const { world, actor, cvs, get } = signed;
  const id = await makeCv(world, actor);
  const [react = 0, docker = 0, english = 0] = await skillIds(world, "react", "docker", "english");
  await cvs.update({ id, setSkills: [{ skillId: react, years: 4, level: null }] });
  const tag = (...skillIds: number[]) =>
    cvs.update({ id, text: { experience: [{ ...JOB, skillIds }] } });
  const read = async () => {
    const { skills, content } = await get(id);
    return {
      skills: skills.map(({ skillId, years }) => [skillId, years]),
      tags: [content?.experience[0]?.skillIds, content?.projects[0]?.skillIds],
    };
  };
  return { ...signed, id, react, docker, english, tag, read };
}

test("a tag that the CV lacks becomes one of its skills, and the others keep their years", async () => {
  const { react, docker, tag, read } = await withJob();
  expect(await tag(react, docker, react)).toEqual({ ok: true, value: {} });
  const { skills, tags } = await read();
  expect(tags[0], "each once").toEqual([react, docker]);
  expect(skills).toHaveLength(2);
  expect(skills).toEqual(
    expect.arrayContaining([
      [react, 4],
      [docker, null],
    ]),
  );
  await tag();
  expect((await read()).skills, "a skill outlives its tags").toHaveLength(2);
});

test("a skill takes its tags along when it is removed, in jobs and in projects", async () => {
  const { world, cvs, id, react, docker, tag, read } = await withJob();
  await tag(react, docker);
  await cvs.update({ id, text: { projects: [{ ...PROJECT, skillIds: [react] }] } });
  expect(await cvs.update({ id, removeSkills: [react] })).toEqual({ ok: true, value: {} });
  expect(await read()).toEqual({ skills: [[docker, null]], tags: [[docker], []] });
  expect((await contentOf(world, id)).projects[0]?.skillIds, "also where it is stored").toEqual([]);

  // One save may hold both: then it is gone.
  await cvs.update({
    ...{ id, removeSkills: [docker] },
    text: { experience: [{ ...JOB, skillIds: [docker] }] },
  });
  expect(await read()).toEqual({ skills: [], tags: [[], []] });
});

test("a job that comes back brings the tags it is sent with", async () => {
  const { cvs, id, react, tag, read } = await withJob();
  await tag(react);
  await cvs.update({ id, text: { experience: [] } });
  await tag(react);
  expect((await read()).tags[0]).toEqual([react]);
});

test("a tag without its skill is left behind, on the page and in the export", async () => {
  const { world, actor, id, react, docker, tag, read } = await withJob();
  await tag(react);
  const content = await contentOf(world, id);
  content.experience[0]?.skillIds.push(docker);
  await world.db
    .update(cv)
    .set({ content: JSON.stringify(content) })
    .where(eq(cv.id, id));
  expect((await read()).tags[0]).toEqual([react]);
  const [exported] = await exportCvs(world.db, actor.userId);
  expect(exported?.content).toMatchObject({ experience: [{ skills: ["react"] }] });
});

test("a tag has to be a skill of the list, and no language", async () => {
  const { react, english, tag, read } = await withJob();
  expect(await tag(react, english)).toEqual(INVALID);
  expect(await tag(99_999_999)).toEqual(INVALID);
  expect(await read()).toEqual({ skills: [[react, 4]], tags: [undefined, undefined] });
  const isTaken = (count: number) =>
    cvChangesSchema.safeParse({
      id: "cv-1",
      text: { experience: [{ ...JOB, skillIds: Array.from({ length: count }, (_, n) => n + 1) }] },
    }).success;
  expect([isTaken(15), isTaken(16)]).toEqual([true, false]);
});

test("a tag doesn't make a CV hold more than 80 skills, and then nothing of the save is kept", async () => {
  const { world, actor, cvs, id, react, docker, english, tag, read } = await withJob();
  const options = await world.core.as(actor).skills.options();
  if (!options.ok) throw new Error(options.error.code);
  const others = options.value.skills
    .map((option) => option.id)
    .filter((one) => ![react, docker, english].includes(one))
    .slice(0, 79);
  await cvs.update({
    id,
    setSkills: others.map((skillId) => ({ skillId, years: null, level: null })),
  });
  expect(await tag(docker)).toEqual({ ok: false, error: { code: "skill_cap_reached" } });
  const { skills, tags } = await read();
  expect([skills.length, tags[0]]).toEqual([80, undefined]);
  expect((await tag(react)).ok, "one that is there already").toBe(true);
});

// ADR 0026, "Hard limits".
test.each([
  ["7 links", "links", 6],
  ["16 projects", "projects", 15],
  ["11 schools", "education", 10],
  ["21 certifications", "certifications", 20],
] as const)("%s are refused, and so are two with one ID", (_, name, max) => {
  const [first] = LISTS[name];
  const isTaken = (ids: number[]) =>
    cvChangesSchema.safeParse({
      ...{ id: "cv-1", text: { [name]: ids.map((id) => ({ ...first, id: `entry-${id}` })) } },
    }).success;
  const ids = Array.from({ length: max }, (_, index) => index);
  expect([isTaken(ids), isTaken([...ids, max]), isTaken([1, 1])]).toEqual([true, false, false]);
});

test("a CV that gets too big says so, and keeps what it had", async () => {
  const { world, actor, cvs, get } = await signedIn();
  const id = await makeCv(world, actor);
  const long = {
    ...{ ...PROJECT, description: "è".repeat(1500) },
    highlights: Array<string>(8).fill("è".repeat(300)),
  };
  const projects = Array.from({ length: 15 }, (_, index) => ({ ...long, id: `long-${index}` }));
  await cvs.update({ id, text: { summary: "Builds boats." } });
  expect(await cvs.update({ id, text: { projects } })).toEqual({
    ok: false,
    error: { code: "cv_too_big" },
  });
  expect((await get(id)).content).toMatchObject({ summary: "Builds boats.", projects: [] });
});

test("text and settings saved at the same moment both count", async () => {
  const { world, actor, cvs, get } = await signedIn();
  const id = await makeCv(world, actor);
  const targetRoleId = await roleId(world, "front-end-developer");
  await Promise.all([
    cvs.update({ id, text: { fullName: "Alex Rossi" } }),
    cvs.update({ id, text: { summary: "Builds boats." } }),
    cvs.update({ id, targetRoleId }),
  ]);
  expect((await get(id)).content).toMatchObject({
    basics: { fullName: "Alex Rossi", headline: "Front-end Developer" },
    summary: "Builds boats.",
  });
});

test("a save says when the headline followed the role, and what is typed wins over it", async () => {
  const { world, actor, cvs, get } = await signedIn();
  const id = await makeCv(world, actor);
  const frontEnd = await roleId(world, "front-end-developer");
  const headline = async () => (await get(id)).content?.basics.headline;
  expect(await cvs.update({ id, targetRoleId: frontEnd })).toEqual({
    ok: true,
    value: { newHeadline: "Front-end Developer" },
  });
  expect(await cvs.update({ id, language: "it", text: { headline: "Costruisco barche" } })).toEqual(
    { ok: true, value: {} },
  );
  expect(await headline()).toBe("Costruisco barche");
  expect(await cvs.update({ id, targetRoleId: null })).toEqual({ ok: true, value: {} });
  expect(await headline()).toBe("Costruisco barche");
});

test("text isn't written over a document that can't be read", async () => {
  const { world, actor, cvs, get } = await signedIn();
  const id = await makeCv(world, actor);
  await world.db.update(cv).set({ content: "{oops" }).where(eq(cv.id, id));
  expect((await get(id)).content).toBeNull();
  expect(await cvs.update({ id, text: { fullName: "Alex" } })).toEqual(INVALID);
  const [row] = await world.db.select().from(cv).where(eq(cv.id, id));
  expect(row?.content).toBe("{oops");
});

test("skills are added, changed and removed, and saving the same again changes nothing", async () => {
  const { world, actor, cvs, get } = await signedIn();
  const id = await makeCv(world, actor);
  const [react = 0, english = 0] = await skillIds(world, "react", "english");
  const save = {
    id,
    setSkills: [
      { skillId: react, years: 0, level: null },
      { skillId: english, years: null, level: "C1" as const },
    ],
  };
  await cvs.update(save);
  await cvs.update(save);
  const { skills } = await get(id);
  expect(skills).toHaveLength(2);
  expect(skills).toContainEqual({
    skillId: react,
    label: { en: "React", it: "React" },
    category: "framework_library",
    isLanguage: false,
    isRetired: false,
    years: 0,
    level: null,
  });
  await cvs.update({
    id,
    setSkills: [{ skillId: react, years: 4, level: null }],
    removeSkills: [english],
  });
  expect((await get(id)).skills).toMatchObject([{ skillId: react, years: 4 }]);
});

test("a level is only for a spoken language, and a skill or role has to exist", async () => {
  const { world, actor, cvs, get } = await signedIn();
  const id = await makeCv(world, actor);
  const [react = 0] = await skillIds(world, "react");
  for (const setSkills of [
    [{ skillId: react, years: null, level: "B2" as const }],
    [{ skillId: 99_999_999, years: null, level: null }],
  ])
    expect(await cvs.update({ id, setSkills })).toEqual(INVALID);
  expect(await cvs.update({ id, targetRoleId: 99_999_999 })).toEqual(INVALID);
  expect(await cvs.create({ name: "", language: "en", targetRoleId: 99_999_999 })).toEqual(INVALID);
  expect((await get(id)).skills).toEqual([]);
});

test("a CV holds 80 skills: one more is refused, and those it has can still change", async () => {
  const { world, actor, cvs, get } = await signedIn();
  const id = await makeCv(world, actor);
  const options = await world.core.as(actor).skills.options();
  if (!options.ok) throw new Error(options.error.code);
  const all = options.value.skills.map((option) => option.id);
  const skill = (skillId: number, years: number | null = null) => ({ skillId, years, level: null });
  const ids = all.slice(0, 81);
  expect((await cvs.update({ id, setSkills: ids.slice(0, 79).map((one) => skill(one)) })).ok).toBe(
    true,
  );
  const last = await Promise.all(
    ids.slice(79).map((one) => cvs.update({ id, setSkills: [skill(one)] })),
  );
  expect(last.filter(({ ok }) => ok)).toHaveLength(1);
  expect(last).toContainEqual({ ok: false, error: { code: "skill_cap_reached" } });
  expect((await get(id)).skills).toHaveLength(80);
  expect((await cvs.update({ id, setSkills: [skill(ids[0] ?? 0, 3)] })).ok).toBe(true);
});

// ADR 0026, "Limits per role".
test.each([
  ["user", 5],
  ["member", 20],
  ["admin", 50],
] as const)("a %s keeps up to %d CVs, also when two are made at once", async (role, cap) => {
  const { cvs, list } = await signedIn(role);
  const add = () => cvs.create({ name: "One more", language: "en", targetRoleId: null });
  for (let made = 1; made < cap; made++) await add();
  const results = await Promise.all([add(), add()]);
  expect(results.filter(({ ok }) => ok)).toHaveLength(1);
  expect(results).toContainEqual({ ok: false, error: { code: "cap_reached" } });
  expect(await list()).toHaveLength(cap);
  expect(await cvs.list()).toMatchObject({ value: { cap } });
});

test("deleting the active CV hands over to the last edited one in its language", async () => {
  const { world, actor, cvs, list } = await signedIn();
  const add = async (name: string, language: "en" | "it") => {
    world.clock.advance(MINUTE);
    return makeCv(world, actor, { name, language });
  };
  const active = await add("Active", "en");
  const edited = await add("English, edited last", "en");
  await add("English", "en");
  const italian = await add("Italian", "it");
  world.clock.advance(MINUTE);
  await cvs.update({ id: edited, name: "English, edited last" });
  world.clock.advance(MINUTE);
  await cvs.update({ id: italian, name: "Italian, edited after that" });

  expect(await cvs.delete({ id: active })).toEqual({
    ok: true,
    value: { newActive: "English, edited last" },
  });
  expect(await cvs.delete({ id: edited })).toMatchObject({ value: { newActive: "English" } });
  const [now] = await list();
  expect(now).toMatchObject({ name: "English", isActive: true });
  // No English one is left after this, so any language will do.
  expect(await cvs.delete({ id: now?.id ?? "" })).toMatchObject({
    value: { newActive: "Italian, edited after that" },
  });
  expect(await cvs.delete({ id: italian })).toMatchObject({ value: { newActive: null } });
  expect(await list()).toEqual([]);
});

test("deleting another CV leaves the active one alone", async () => {
  const { world, actor, cvs, list } = await signedIn();
  await makeCv(world, actor, { name: "Active" });
  const other = await makeCv(world, actor, { name: "Other", skills: ["react"] });
  expect(await cvs.delete({ id: other })).toEqual({ ok: true, value: { newActive: null } });
  expect(await list()).toMatchObject([{ name: "Active", isActive: true }]);
});

test("another CV can be made active, and the active one comes first", async () => {
  const { world, actor, cvs, list } = await signedIn();
  await makeCv(world, actor, { name: "First" });
  const second = await makeCv(world, actor, { name: "Second" });
  expect((await cvs.setActive({ id: second })).ok).toBe(true);
  expect((await list()).map(({ name, isActive }) => [name, isActive])).toEqual([
    ["Second", true],
    ["First", false],
  ]);
});

test("another user's CV isn't there, whatever is asked of it", async () => {
  const { world, actor, get } = await signedIn();
  const id = await makeCv(world, actor, { name: "Mine", skills: ["react"] });
  for (const role of ["user", "member", "admin"] as const) {
    const { cv: theirs } = world.core.as(await actorOf(world, role));
    expect(await theirs.get({ id })).toEqual(NOT_FOUND);
    expect(await theirs.update({ id, name: "Taken", removeSkills: [1, 2, 3] })).toEqual(NOT_FOUND);
    expect(await theirs.update({ id, text: { fullName: "Taken" } })).toEqual(NOT_FOUND);
    expect(await theirs.setActive({ id })).toEqual(NOT_FOUND);
    expect(await theirs.delete({ id })).toEqual(NOT_FOUND);
    const copy = { id, name: "Taken", language: "en", targetRoleId: null } as const;
    expect(await theirs.clone(copy)).toEqual(NOT_FOUND);
    expect(JSON.stringify(await theirs.list())).not.toContain(id);
  }
  expect(await get(id)).toMatchObject({ name: "Mine", isActive: true, skills: [{}] });
  expect(await headlineOf(world, id)).toBeNull();
  expect((await contentOf(world, id)).basics.fullName).toBeNull();
});

test("a user's CVs go with the user", async () => {
  const { world, actor } = await signedIn();
  await makeCv(world, actor, { skills: ["react", "english"] });
  await env.DB.prepare("DELETE FROM user WHERE id = ?").bind(actor.userId).run();
  expect(await world.db.select().from(cv).where(eq(cv.userId, actor.userId))).toEqual([]);
});

test("a template and its options are saved, and a CV keeps them through other changes", async () => {
  const { world, actor, cvs, get } = await signedIn();
  const id = await makeCv(world, actor);
  expect(await get(id)).toMatchObject({
    template: "letter",
    templateOptions: { techLine: true, skillYears: false },
  });
  await cvs.update({ id, template: "compact" });
  await cvs.update({ id, templateOptions: { techLine: false, skillYears: true } });
  await cvs.update({ id, language: "it", text: { summary: "Barche." } });
  expect(await get(id)).toMatchObject({
    template: "compact",
    templateOptions: { techLine: false, skillYears: true },
  });
  expect(cvChangesSchema.safeParse({ id, template: "sidebar" }).success).toBe(false);
});

test("template options that can't be read are the usual ones, until the user picks again", async () => {
  const { world, actor, cvs, get } = await signedIn();
  const id = await makeCv(world, actor);
  await world.db.update(cv).set({ templateOptions: "broken" }).where(eq(cv.id, id));
  expect((await get(id)).templateOptions).toEqual({ techLine: true, skillYears: false });
  await cvs.update({ id, templateOptions: { techLine: false, skillYears: false } });
  expect((await get(id)).templateOptions).toEqual({ techLine: false, skillYears: false });
});

test("a CV's skills say what kind they are", async () => {
  const { world, actor, cvs, get } = await signedIn();
  const id = await makeCv(world, actor);
  const [typescript = 0, react = 0] = await skillIds(world, "typescript", "react");
  await cvs.update({
    id,
    setSkills: [typescript, react].map((skillId) => ({ skillId, years: null, level: null })),
  });
  const kinds = new Map((await get(id)).skills.map((one) => [one.label.en, one.category]));
  expect(kinds).toEqual(
    new Map([
      ["TypeScript", "programming_language"],
      ["React", "framework_library"],
    ]),
  );
});
