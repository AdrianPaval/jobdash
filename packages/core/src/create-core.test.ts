import { env } from "cloudflare:workers";
import { expect, test } from "vitest";
import { makeActor, testCore } from "./testing/index";

test("the test core runs on a migrated database and a file store", async () => {
  expect(await testCore(env).core.system().health()).toEqual({ database: "ok", files: "ok" });
});

test("the factories make a signed-in user of each role, and tests in one file don't clash", async () => {
  const [first, second] = [testCore(env), testCore(env)];
  const actors = [await makeActor(first), await makeActor(second, "member")];
  expect(actors.map(({ role }) => role)).toEqual(["user", "member"]);
  expect(new Set(actors.map(({ userId }) => userId)).size).toBe(2);
});

test("a Worker under test can't reach the internet", async () => {
  const answer = await fetch("https://example.com/feed.json");
  expect(answer.status).toBe(500);
  expect(await answer.text()).toMatch(/tried to reach the internet/);
});
