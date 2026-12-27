import { env } from "cloudflare:workers";
import { expect, test } from "vitest";
import { makeActor, testCore } from "../testing/index";

test("the search scope is Remote and Italy until the user changes it, and then stays", async () => {
  const world = testCore(env);
  const { account } = world.core.as(await makeActor(world));
  expect(await account.scope()).toEqual({ ok: true, value: { remote: true, italy: true } });
  for (const scope of [
    { remote: false, italy: true },
    { remote: false, italy: false },
  ]) {
    expect(await account.saveScope(scope)).toEqual({ ok: true, value: undefined });
    expect(await account.scope()).toEqual({ ok: true, value: scope });
  }
});
