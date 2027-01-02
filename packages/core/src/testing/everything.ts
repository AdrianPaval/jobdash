import { aiUsage } from "@jobdash/db/schema/ai";
import { twoFactor } from "@jobdash/db/schema/auth";
import type { Actor } from "../access/index";
import { makeCv, makeExternal } from "./factories";
import { listAllJobs } from "./list-all-jobs";
import type { TestCore } from "./test-core";

/** Everything someone can make, two-factor sign-in included. Needs one job. Returns the ID of their CV. */
export async function useEverything(world: TestCore, actor: Actor) {
  const { account, applications } = world.core.as(actor);
  await world.core.visitor().seedSandbox(actor.userId, "en"); // a guest's demo data
  const cvId = await makeCv(world, actor, { skills: ["docker"] });
  await account.saveScope({ remote: true, italy: false });
  const [job] = await listAllJobs(world);
  const saved = await applications.save({ jobId: job?.id ?? 0 });
  if (!saved.ok) throw new Error(saved.error.code);
  await makeExternal(world, actor);
  const list = await applications.applyNext();
  const sent = await applications.markSent({
    target: { id: (list.ok && list.value.waiting[0]?.id) || "" },
    ...{ cvId, sentOn: new Date(world.clock.now()).toISOString().slice(0, 10) },
  });
  if (!sent.ok) throw new Error(sent.error.code);
  const id = world.ids.new();
  await world.db
    .insert(twoFactor)
    .values({ id, userId: actor.userId, secret: "secret", backupCodes: "codes" });
  await world.db.insert(aiUsage).values({
    ...{ id: world.ids.new(), userId: actor.userId, payer: actor.role, task: "test.task" },
    ...{ provider: "anthropic", model: "claude-haiku-5-5", status: "settled" },
    ...{ estCostMicros: 20, actualCostMicros: 10, createdAt: new Date(world.clock.now()) },
  });
  return cvId;
}

/** What each table with a `user_id` holds of one user, and the skills of one of their CVs. */
export async function rowsOf({ db }: TestCore, userId: string, cvId: string) {
  const DB = db.$client;
  const { results: tables } = await DB.prepare(
    "SELECT m.name FROM sqlite_master m JOIN pragma_table_info(m.name) c WHERE m.type = 'table' AND c.name = 'user_id'",
  ).all<{ name: string }>();
  const read = async (table: string, column: string, value: string) => {
    const found = DB.prepare(`SELECT * FROM "${table}" WHERE "${column}" = ?`).bind(value);
    return [table, (await found.all()).results] as const;
  };
  const rows = tables.map(({ name }) => read(name, "user_id", userId));
  return Object.fromEntries(await Promise.all([...rows, read("cv_skill", "cv_id", cvId)]));
}
