import { env } from "cloudflare:workers";
import { cv, cvSkill } from "@jobdash/db/schema/cv";
import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import type { Role } from "../access/index";
import { makeActor, makeOwner, roleId, skillIds, testCore } from "../testing/index";
import { cvChangesSchema, cvCopySchema, type CvChanges } from "./schemas";

const MINUTE = 60_000;

/** Someone with one full English CV, in which every kind of field is filled in. */
async function withFullCv(role: Role = "member") {
  const world = testCore(env);
  const actor = role === "admin" ? await makeOwner(world) : await makeActor(world, role);
  const { cv: cvs } = world.core.as(actor);
  const [react = 0, docker = 0, english = 0] = await skillIds(world, "react", "docker", "english");
  const targetRoleId = await roleId(world, "front-end-developer");
  const made = await cvs.create({ name: "Front-end", language: "en", targetRoleId });
  if (!made.ok) throw new Error(made.error.code);
  const { id } = made.value;
  const time = { start: "2021-04", end: null };
  const job = { ...time, id: "job-01", role: "Developer", organisation: "Fiordo (demo)" };
  const project = { ...time, id: "proj-01", name: "Tides", role: "Author", url: null };
  const school = { start: "2014", end: "2018", id: "edu-01", notes: "First class" };
  const saved = await cvs.update({
    id,
    template: "compact",
    templateOptions: { techLine: false, skillYears: true },
    setSkills: [
      { skillId: react, years: 4, level: null },
      { skillId: docker, years: null, level: null },
      { skillId: english, years: null, level: "C1" },
    ],
    text: {
      ...{ fullName: "Alex Rossi", email: "alex@example.com", phone: "000", city: "Torino" },
      ...{ summary: "I build boats.", privacyConsent: true },
      links: [{ id: "link-01", label: "Site", url: "https://alex.example" }],
      experience: [
        {
          ...{ ...job, location: "Genova", description: "Apps", highlights: ["One", "Two"] },
          skillIds: [react, docker],
        },
      ],
      projects: [{ ...project, description: "A test", highlights: ["Open"], skillIds: [react] }],
      education: [{ ...school, qualification: "Degree", institution: "University (demo)" }],
      certifications: [
        { id: "cert-01", name: "Boats", issuer: "Harbour (demo)", issued: "2020-05", url: null },
      ],
    },
  });
  if (!saved.ok) throw new Error(saved.error.code);
  world.clock.advance(MINUTE);
  const get = async (cvId: string) => {
    const found = await cvs.get({ id: cvId });
    if (!found.ok) throw new Error(found.error.code);
    return found.value;
  };
  const clone = async (changes: Partial<Parameters<typeof cvs.clone>[0]> = {}) => {
    const copy = await cvs.clone({ id, name: "Copy", language: "en", targetRoleId, ...changes });
    if (!copy.ok) throw new Error(copy.error.code);
    return copy.value.id;
  };
  return { world, actor, cvs, id, targetRoleId, react, docker, get, clone };
}

test("a copy has all of it, and says what it is a copy of", async () => {
  const { world, cvs, id, get, clone } = await withFullCv();
  const original = await get(id);
  const copy = await get(await clone());
  expect(original.skills).toHaveLength(3);
  expect(copy).toEqual({
    ...original,
    ...{ id: copy.id, name: "Copy", isActive: false, updatedAt: copy.updatedAt },
    clonedFrom: { id, name: "Front-end" },
  });
  expect(copy.updatedAt.getTime()).toBe(original.updatedAt.getTime() + MINUTE);
  expect(copy).toMatchObject({
    template: "compact",
    templateOptions: { techLine: false, skillYears: true },
    content: { privacyConsent: true, summary: "I build boats." },
  });
  // The active one first, and the newest copy right after it.
  world.clock.advance(MINUTE);
  await clone({ name: "Later" });
  expect(await cvs.list()).toMatchObject({
    value: {
      cvs: [
        { id, clonedFrom: null },
        { name: "Later", clonedFrom: { id } },
        { name: "Copy", clonedFrom: { id, name: "Front-end" } },
      ],
    },
  });
});

test("nothing done to a copy reaches the original, nor the other way round", async () => {
  const { cvs, id, react, docker, get, clone } = await withFullCv();
  const original = await get(id);
  const copyId = await clone();
  await cvs.update({
    id: copyId,
    ...{ name: "Mine", language: "it", targetRoleId: null, template: "letter" },
    templateOptions: { techLine: true, skillYears: false },
    setSkills: [{ skillId: react, years: 9, level: null }],
    removeSkills: [docker],
    text: { fullName: "Someone else", experience: [], privacyConsent: false },
  });
  expect(await get(id)).toEqual(original);
  const copy = await get(copyId);
  await cvs.update({ id, removeSkills: [react], text: { summary: null, projects: [] } });
  expect(await get(copyId)).toEqual(copy);
});

test("deleting the original keeps the copy, without what it was copied from", async () => {
  const { cvs, id, get, clone } = await withFullCv();
  const copyId = await clone({ language: "it" });
  const before = await get(copyId);
  expect(before.needsTranslation).toBe(true);
  await cvs.delete({ id });
  expect(await get(copyId)).toEqual({
    ...before,
    ...{ isActive: true, clonedFrom: null, needsTranslation: false },
  });
});

test("a headline that is the role's name follows the copy's role and language, and no other text", async () => {
  const { world, cvs, id, get, clone } = await withFullCv();
  const headlineOf = async (cvId: string) => (await get(cvId)).content?.basics.headline;
  expect(await headlineOf(id)).toBe("Front-end Developer");
  const italian = await get(await clone({ language: "it" }));
  expect(italian.content?.basics.headline).toBe("Sviluppatore front-end");
  expect(italian.content).toMatchObject({ summary: "I build boats.", privacyConsent: true });
  const targetRoleId = await roleId(world, "data-engineer");
  expect(await headlineOf(await clone({ targetRoleId }))).toBe("Data Engineer");
  await cvs.update({ id, text: { headline: "Boat builder" } });
  expect(await headlineOf(await clone({ language: "it", targetRoleId }))).toBe("Boat builder");
  await cvs.update({ id, text: { headline: null } });
  expect(await headlineOf(await clone()), "the same CV stays as it is").toBeNull();
});

test("the translate notice stays until the text is edited", async () => {
  const { cvs, react, docker, get, clone } = await withFullCv();
  expect((await get(await clone())).needsTranslation, "the same language").toBe(false);
  const id = await clone({ language: "it" });
  const waits = async () => (await get(id)).needsTranslation;
  expect(await waits()).toBe(true);
  const experience = (await get(id)).content?.experience ?? [];
  for (const changes of [
    { name: "Italian" },
    { template: "letter" },
    { targetRoleId: null }, // the headline goes along
    { setSkills: [{ skillId: react, years: 7, level: null }] },
    { removeSkills: [docker] }, // its tags go along
    { text: { privacyConsent: false } },
    { text: { experience: experience.map((job) => ({ ...job, skillIds: [] })) } },
    { text: { summary: "I build boats." } },
  ] satisfies Omit<CvChanges, "id">[]) {
    expect(await cvs.update({ id, ...changes })).not.toHaveProperty("value.needsTranslation");
    expect(await waits(), JSON.stringify(changes)).toBe(true);
  }
  // It has nothing to say while both are in one language.
  await cvs.update({ id, language: "en" });
  expect(await waits()).toBe(false);
  await cvs.update({ id, language: "it" });
  expect(await waits()).toBe(true);
  expect(await cvs.update({ id, text: { summary: "Costruisco barche." } })).toEqual({
    ok: true,
    value: { needsTranslation: false },
  });
  expect(await waits()).toBe(false);
});

test("the translate notice stays away once it is dismissed", async () => {
  const { cvs, get, clone } = await withFullCv();
  const id = await clone({ language: "it" });
  await cvs.update({ id, needsTranslation: false });
  await cvs.update({ id, name: "Italian" });
  expect((await get(id)).needsTranslation).toBe(false);
  expect(cvChangesSchema.safeParse({ id, needsTranslation: true }).success).toBe(false);
});

test("two copies at once for the last place give one, and no skills without a CV", async () => {
  const { world, actor, cvs, id, clone } = await withFullCv("user");
  for (let made = 1; made < 4; made++) await clone();
  const copy = { id, name: "Last", language: "it", targetRoleId: null } as const;
  const results = await Promise.all([cvs.clone(copy), cvs.clone(copy)]);
  expect(results.filter(({ ok }) => ok)).toHaveLength(1);
  expect(results).toContainEqual({ ok: false, error: { code: "cap_reached" } });
  expect(await cvs.clone(copy)).toEqual({ ok: false, error: { code: "cap_reached" } });
  const rows = await world.db.select({ id: cv.id }).from(cv).where(eq(cv.userId, actor.userId));
  expect(rows).toHaveLength(5);
  const orphans = await env.DB.prepare(
    "SELECT count(*) AS n FROM cv_skill WHERE cv_id NOT IN (SELECT id FROM cv)",
  ).first("n");
  expect(orphans).toBe(0);
  const skills = await Promise.all(
    rows.map((row) => world.db.$count(cvSkill, eq(cvSkill.cvId, row.id))),
  );
  expect(skills).toEqual([3, 3, 3, 3, 3]);
});

test("a CV that can't be read isn't copied, and neither is one into a role that isn't there", async () => {
  const { world, cvs, id, clone } = await withFullCv();
  const invalid = { ok: false, error: { code: "invalid_input" } };
  const copy = { id, name: "Copy", language: "en", targetRoleId: null } as const;
  expect(await cvs.clone({ ...copy, targetRoleId: 999_999 })).toEqual(invalid);
  await world.db.update(cv).set({ content: "{oops" }).where(eq(cv.id, id));
  expect(await cvs.clone(copy)).toEqual(invalid);
  await expect(clone()).rejects.toThrow("invalid_input");
  expect(await cvs.list()).toMatchObject({ value: { cvs: [{ id }] } });
  expect(cvCopySchema.safeParse({ ...copy, name: " " }).success).toBe(false);
});

test("a copy is active at once only when no CV is", async () => {
  const { actor, cvs, id, get, clone } = await withFullCv();
  expect((await get(await clone())).isActive).toBe(false);
  await env.DB.prepare("UPDATE user_pref SET active_cv_id = NULL WHERE user_id = ?")
    .bind(actor.userId)
    .run();
  expect(await cvs.clone({ id, name: "Now", language: "en", targetRoleId: null })).toMatchObject({
    value: { name: "Now", isActive: true },
  });
});
