import { buildFixtureCatalog, catalogSql, insightsSql } from "../packages/core/src/testing/index";
import { afterAll, beforeAll, expect, test } from "vitest";
import { getSignInState } from "../apps/web/src/server/auth/sign-in-state";
import { browser, startAuth, type TestAuth } from "../apps/web/src/server/auth/testing/test-auth";
import { signIn } from "../apps/web/src/server/auth/testing/users";
import { peopleSql } from "./seed-people";
import { runScript } from "./testing/run-script";

let app: TestAuth;
beforeAll(async () => {
  app = await startAuth();
});
afterAll(() => app.stop());

test.each([["--env", "production"], ["--env", "prod"], []])(
  "never seeds production (%s %s)",
  async (...args) => {
    const { code, output } = await runScript("seed.ts", args);
    expect(code).toBe(1);
    expect(output).toContain("Usage: pnpm db:seed --env <local|preview>");
  },
);

test("the made-up guest finds the demo data, however often it runs", async () => {
  const now = new Date();
  const jobs = catalogSql(app.deps.db, buildFixtureCatalog({ count: 300, seed: 1, now }));
  const people = await peopleSql(jobs, now);
  for (let run = 1; run <= 2; run++) await app.DB.exec(`${jobs}\n${people}`);
  const tagsOf = async (cvId = "") => {
    const { results } = await app.DB.prepare(
      `SELECT skill.slug FROM cv, json_each(cv.content, '$.experience[0].skillIds') AS tag
       JOIN skill ON skill.id = tag.value WHERE cv.id = ? ORDER BY tag.key LIMIT 5`,
    )
      .bind(cvId)
      .all<{ slug: string }>();
    return results.map(({ slug }) => slug);
  };
  /** The skills of the copy of the CV that was sent whose ID and name belong together. */
  const copiedSkillsOf = (id = "") =>
    app.DB.prepare(
      `SELECT count(*) AS n FROM application JOIN cv_snapshot ON cv_snapshot.id = cv_snapshot_id,
       json_each(cv_snapshot.skills) AS one
       JOIN skill ON skill.id = one.value ->> 'skillId' AND skill.slug = one.value ->> 'slug'
       WHERE application.id = ?`,
    )
      .bind(id)
      .first<number>("n");
  const contents = async (email: string) => {
    const visitor = browser(app);
    expect((await signIn(visitor, email)).status).toBe(200);
    const state = await getSignInState(app.auth, visitor.headers());
    if (state.status !== "signed-in") throw new Error("Not signed in");
    const { cv, applications } = app.core.as(state.actor);
    const [cvs, list] = [await cv.list(), await applications.applyNext()];
    const sent = await applications.list({ view: "active" });
    if (!cvs.ok || !list.ok || !sent.ok) throw new Error("Nothing to read");
    return {
      skills: cvs.value.cvs.map(({ name, skillCount }) => [name, skillCount]),
      tags: await tagsOf(cvs.value.cvs[0]?.id),
      sent: sent.value.counts,
      copied: await copiedSkillsOf(sent.value.sent[0]?.id),
      matches: list.value.waiting.map(({ job }) => (job?.match?.percent ?? 0) > 0),
    };
  };
  expect(await contents("guest@example.com")).toEqual({
    skills: [
      ["Software Engineer · EN (demo)", 17],
      ["Software Engineer · IT (demo)", 17],
    ],
    // Their IDs went from one database to another, and still name the same skills.
    tags: ["typescript", "react", "node-js", "postgresql", "sql"],
    sent: { active: 3, finished: 1 },
    copied: 17,
    matches: [true, true, true, true, true],
  });
  expect(await contents("member@example.com")).toEqual({
    ...{ skills: [], tags: [], matches: [], copied: 0, sent: { active: 0, finished: 0 } },
  });
});

test("the insights go back a year, a day at a time and then a week, and each day is written once", async () => {
  const now = new Date("2026-06-15T10:00:00Z"); // a Monday
  const count = (sql: string) => sql.match(/insert into "market_day"/gi)?.length;
  const all = insightsSql(now, new Set());
  expect(count(all), "every day of 52 weeks, and today").toBe(365);
  await app.DB.exec(all);
  const { results } = await app.DB.prepare(
    "SELECT day FROM market_day WHERE completed_at IS NOT NULL ORDER BY day",
  ).all<{ day: string }>();
  expect(results).toHaveLength(365);
  expect([results[0]?.day, results[364]?.day]).toEqual(["2025-06-16", "2026-06-15"]);
  const complete = new Set(results.map(({ day }) => day));
  expect(count(insightsSql(now, complete)), "only today again").toBe(1);
  const tomorrow = new Date("2026-06-16T10:00:00Z");
  expect(count(insightsSql(tomorrow, complete)), "and a day that wasn't over").toBe(2);
});
