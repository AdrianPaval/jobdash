import { env } from "cloudflare:workers";
import { strFromU8, unzipSync } from "fflate";
import { expect, test } from "vitest";
import { z } from "zod";
import { emptyCvContent } from "../cv/content";
import {
  addAccount,
  makeActor,
  makeCv,
  makeOwner,
  makePosting,
  makeUser,
  newSource,
  runSource,
  skillIds,
  testCore,
  useEverything,
  type TestCore,
} from "../testing/index";
import type { Actor } from "../access/index";

/** Where each table with user data shows in `export.json`, or why it doesn't. */
const TABLES: Record<string, { in: string } | { leftOut: string }> = {
  user: { in: "account" },
  account: { in: "signInMethods" },
  session: { in: "sessions" },
  invite_redemption: { in: "inviteUsed" },
  user_pref: { in: "preferences" },
  ai_usage: { in: "aiUsage" },
  cv: { in: "cvs" },
  cv_skill: { in: "cvs.0.skills" },
  application: { in: "applications" },
  application_event: { in: "applications.0.history" },
  cv_snapshot: { in: "sentCvs" },
  two_factor: { leftOut: "Secrets. `account.hasTwoFactor` says whether it is on." },
  verification: { leftOut: "Short-lived secrets, such as a reset link." },
  invite: { leftOut: "Only the owner makes them, and they can hold someone else's email." },
};

/** Every table that points at a user, at something that does, or keeps a user's ID on its own. */
async function tablesWithUserData() {
  const { results: links } = await env.DB.prepare(
    `SELECT m.name AS name, f."table" AS target FROM sqlite_master m JOIN pragma_foreign_key_list(m.name) f WHERE m.type = 'table'`,
  ).all<{ name: string; target: string }>();
  const { results: columns } = await env.DB.prepare(
    "SELECT m.name AS name FROM sqlite_master m JOIN pragma_table_info(m.name) c WHERE m.type = 'table' AND c.name LIKE '%user_id'",
  ).all<{ name: string }>();
  const found = new Set(["user", ...columns.map(({ name }) => name)]);
  for (let size = 0; size !== found.size;) {
    size = found.size;
    for (const { name, target } of links) if (found.has(target)) found.add(name);
  }
  return found;
}

const storeContent = (cvId: string, content: string) =>
  env.DB.prepare("UPDATE cv SET content = ? WHERE id = ?").bind(content, cvId).run();

const exportSchema = z.looseObject({
  cvs: z.array(z.looseObject({ content: z.unknown() })),
});
async function read(world: TestCore, actor: Actor) {
  const answer = await world.core.as(actor).account.exportData();
  if (!answer.ok) throw new Error(answer.error.code);
  const files = unzipSync(answer.value.zip);
  const text = (name: string) => strFromU8(files[name] ?? new Uint8Array());
  return {
    fileName: answer.value.fileName,
    names: Object.keys(files),
    text: text("export.json"),
    data: exportSchema.parse(JSON.parse(text("export.json"))),
    schema: z.fromJSONSchema(
      JSON.parse(text("cv-content.schema.json")) as z.core.JSONSchema.BaseSchema,
    ),
  };
}

test("every table with user data is in the export, or left out for a reason", async () => {
  const tables = await tablesWithUserData();
  // It keeps the user's ID in `value`, where no column or key shows it.
  expect([...tables, "verification"].sort()).toEqual(Object.keys(TABLES).sort());
});

test("the export holds a part of each table, and no ID or secret of ours", async () => {
  const world = testCore(env);
  const { core, ids, clock } = world;
  const { invites } = core.as(await makeOwner(world)).admin;
  const invite = await invites.create({ role: "user", lang: "it", days: 7, maxUses: 1 });
  if (!invite.ok) throw new Error("No invite");
  const userId = ids.new();
  await core.visitor().claim({ inviteId: invite.value.id, userId, email: "" });
  await makeUser(world, { id: userId });
  await addAccount(world, userId);
  await addAccount(world, userId, "github");
  const now = new Date(clock.now());
  await env.DB.prepare(
    `INSERT INTO session (id, user_id, token, ip_address, user_agent, created_at, updated_at, expires_at)
      VALUES (?1, ?2, 'session-token', '203.0.113.7', 'Firefox', ?3, ?3, ?3)`,
  )
    .bind(ids.new(), userId, now.getTime())
    .run();
  await runSource(world, newSource(), [makePosting({ title: "Boat Engineer" })]);
  const actor = { userId, role: "user", twoFactorPassed: true, signedInAt: now } as const;
  const cvId = await useEverything(world, actor);

  const { data, text, names, fileName } = await read(world, actor);
  expect(names).toEqual(["export.json", "cv-content.schema.json"]);
  expect(fileName).toBe("jobdash-export-2026-06-15.zip");
  for (const [table, where] of Object.entries(TABLES)) {
    if (!("in" in where)) continue;
    const part = where.in
      .split(".")
      .reduce<unknown>((value, key) => (value as Record<string, unknown> | undefined)?.[key], data);
    expect(part, table).toBeTruthy();
    expect(part, table).not.toEqual([]);
  }
  expect(data).toMatchObject({
    ...{ format: "jobdash-export", version: 1, generatedAt: new Date(clock.now()).toISOString() },
    account: { email: `${userId}@example.com`, role: "guest" },
    signInMethods: [{ type: "password" }, { type: "github", accountNumber: `number-of-${userId}` }],
    sessions: [{ ipAddress: "203.0.113.7", browser: "Firefox" }],
    inviteUsed: { role: "guest", language: "it" },
    preferences: { searchRemote: true, searchItaly: false },
  });
  // One was sent, with a copy of the CV that it names by number.
  const history = [{ status: "applied", on: "2026-06-15" }];
  const { applications, sentCvs } = data as unknown as {
    applications: unknown[];
    sentCvs: { number: number; name: string }[];
  };
  const copy = sentCvs.find(({ name }) => name === "Demo CV");
  expect(copy).toMatchObject({ skills: [{ slug: "docker", label: "Docker" }] });
  expect(applications).toContainEqual(
    expect.objectContaining({
      cvSent: copy?.number,
      history: [expect.objectContaining(history[0])],
    }),
  );
  expect(text).toContain("Boat Engineer");
  expect(text).toContain("Lighthouse Engineer");
  for (const secret of ["session-token", "password-hash", '"secret"', '"codes"', cvId])
    expect(text).not.toContain(secret);
  // The ID is only inside the email and the made-up GitHub number of this test.
  const others = text.replaceAll(`${userId}@example.com`, "").replaceAll(`number-of-${userId}`, "");
  expect(others.replace(/"name": "[^"]*"/, "")).not.toContain(`"${userId}"`);
  expect(others).not.toMatch(/"(id|\w+Ids?)":/);
});

test("a CV's content fits the schema that comes with it, with skills by name", async () => {
  const world = testCore(env);
  const actor = await makeActor(world);
  const cvId = await makeCv(world, actor, { name: "Full", skills: ["docker"] });
  const [docker = 0] = await skillIds(world, "docker");
  const dates = { start: "2020-01", end: null };
  const content = {
    ...emptyCvContent("en", "Engineer"),
    experience: [
      {
        ...{ id: "abcdef", ...dates, role: "Engineer", organisation: "Fiordo", location: null },
        ...{ description: null, highlights: ["Built boats"], skillIds: [docker] },
      },
    ],
    education: [
      { id: "bcdefg", ...dates, qualification: "Degree", institution: null, notes: null },
    ],
    certifications: [{ id: "cdefgh", name: "Sailing", issuer: null, issued: "2019", url: null }],
  };
  await storeContent(cvId, JSON.stringify(content));

  const { data, schema } = await read(world, actor);
  const exported = data.cvs[0]?.content;
  expect(exported).toMatchObject({
    experience: [{ role: "Engineer", highlights: ["Built boats"], skills: ["docker"] }],
  });
  expect(JSON.stringify(exported)).not.toMatch(/"id"|skillIds|abcdef/);
  expect(schema.safeParse(exported)).toMatchObject({ success: true });
  // The schema would catch what it must.
  expect(schema.safeParse({ ...(exported as object), id: "abcdef" }).success).toBe(false);
  expect(schema.safeParse({ ...(exported as object), summary: 1 }).success).toBe(false);
});

test("a CV that can't be read is exported as it is stored", async () => {
  const world = testCore(env);
  const actor = await makeActor(world);
  const cvId = await makeCv(world, actor);
  const [docker = 0] = await skillIds(world, "docker");
  const stored = async (content: string) => {
    await storeContent(cvId, content);
    const [cv] = (await read(world, actor)).data.cvs;
    expect(cv?.content).toBeNull();
    return cv?.contentAsStored;
  };
  // Its IDs are ours, so they stay out here too, whatever is in their place.
  const entries = [{ id: "abcdef", skillIds: [docker, "mine"] }, { skillIds: docker }];
  expect(await stored(JSON.stringify({ summary: 1, experience: entries }))).toEqual({
    summary: 1,
    experience: [{ skills: ["docker", "mine"] }, { skills: ["docker"] }],
  });
  expect(await stored("Not JSON")).toBe("Not JSON");
});

test("template options that can't be read don't stop the export", async () => {
  const world = testCore(env);
  const actor = await makeActor(world);
  const cvId = await makeCv(world, actor);
  expect((await read(world, actor)).data.cvs[0]?.templateOptions).toEqual({
    techLine: true,
    skillYears: false,
  });
  await env.DB.prepare("UPDATE cv SET template_options = 'broken' WHERE id = ?").bind(cvId).run();
  expect((await read(world, actor)).data.cvs[0]?.templateOptions).toBe("broken");
});

test("a new account can be exported too", async () => {
  const world = testCore(env);
  const { data } = await read(world, await makeActor(world, "member"));
  expect(data).toMatchObject({ inviteUsed: null, cvs: [], applications: [], sentCvs: [] });
});
