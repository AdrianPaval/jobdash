import { createScheduledController, introspectWorkflow } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { http as msw, HttpResponse } from "msw";
import { afterEach, beforeEach, expect, test } from "vitest";
import { EVERY_JOB, makeActor, testCore } from "@jobdash/core/testing";
import { adapters } from "./adapters/index";
import page1 from "./adapters/jobicy/fixtures/page-1.json";
import page2 from "./adapters/jobicy/fixtures/page-2.json";
import { network } from "./testing/network";
import { jobicy } from "./adapters/jobicy/index";
import worker from "./worker";

const realLimits = jobicy.limits;
const FEED = "https://jobicy.com/api/jobs";

/** Starts a run through its binding, without the real waits, and gives what it reports at the end. */
async function run(start: () => Promise<unknown>) {
  await using workflow = await introspectWorkflow(env.INGEST);
  await workflow.modifyAll((instance) => instance.disableRetryDelays());
  await start();
  const [instance, ...others] = await workflow.get();
  if (!instance) throw new Error("No run was started");
  expect(others).toEqual([]);
  await instance.waitForStatus("complete");
  return (await instance.getOutput()) as unknown;
}
const byHand = () => env.INGEST.create({ params: { kind: "run", trigger: "manual" } });

const answerWithFixture = () => {
  network.use(
    msw.get(FEED, ({ request }) =>
      HttpResponse.json(new URL(request.url).searchParams.has("cursor") ? page2 : page1),
    ),
  );
};

beforeEach(() => {
  jobicy.limits = { requestsPerDay: 100 }; // these runs follow each other within seconds
});
afterEach(() => {
  jobicy.limits = realLimits;
  adapters.splice(1); // the sources a test added
});

test("a run reads every page and stores the jobs, and a second one adds none", async () => {
  answerWithFixture();
  expect(await run(byHand)).toEqual({
    status: "ok",
    sources: { jobicy: { status: "ok", fetched: 16, new: 6, updated: 0, invalid: 0 } },
  });
  expect(await run(byHand)).toMatchObject({ status: "ok", sources: { jobicy: { new: 0 } } });

  const world = testCore(env);
  const list = await world.core.as(await makeActor(world)).jobs.search(EVERY_JOB);
  expect(list).toMatchObject({ ok: true, value: { total: 6 } });
});

test("a source that fails doesn't take the others or the run down", async () => {
  answerWithFixture();
  let attempts = 0;
  adapters.push({
    key: "broken",
    limits: { requestsPerDay: 10 },
    fetchPage: () => {
      attempts++;
      return Promise.reject(new Error("http_503"));
    },
    recorded: () => null,
  });
  expect(await run(byHand)).toMatchObject({
    status: "partial",
    sources: { jobicy: { status: "ok" }, broken: { status: "failed", problem: "http_503" } },
  });
  expect(attempts, "one try and three more").toBe(4);
});

test("a page that fails once is read again", async () => {
  answerWithFixture();
  network.use(msw.get(FEED, () => new HttpResponse(null, { status: 503 }), { once: true }));
  expect(await run(byHand)).toMatchObject({ sources: { jobicy: { status: "ok", fetched: 16 } } });
});

test("a feed whose items we can't read is degraded", async () => {
  const jobs = page1.jobs.map(({ jobTitle, ...job }) => ({ ...job, title: jobTitle }));
  network.use(msw.get(FEED, () => HttpResponse.json({ ...page1, jobs, nextCursor: null })));
  expect(await run(byHand)).toMatchObject({
    status: "partial",
    sources: { jobicy: { status: "degraded", invalid: 8 } },
  });
});

test("the cron starts one run, and only one for the same time", async () => {
  answerWithFixture();
  const fire = () =>
    worker.scheduled(
      createScheduledController({
        cron: "17 3 * * *",
        scheduledTime: new Date("2026-06-15T03:17:00Z"),
      }),
      env,
    );
  const report = await run(async () => {
    await fire();
    await fire();
  });
  expect(report).toMatchObject({ status: "ok" });
});

test("Jobicy is read at most once an hour, whoever starts the run", async () => {
  jobicy.limits = realLimits;
  let requests = 0;
  network.use(
    msw.get(FEED, () => {
      requests++;
      return HttpResponse.json(page2);
    }),
  );
  await run(byHand); // the tests before this one may have read it already
  requests = 0;
  expect(await run(byHand)).toMatchObject({
    status: "nothing_read",
    sources: { jobicy: { status: "resting" } },
  });
  expect(requests).toBe(0);
});

test("an answer that won't change is asked for once, and its code is kept", async () => {
  let requests = 0;
  network.use(
    msw.get(FEED, () => {
      requests++;
      return new HttpResponse(null, { status: 404 });
    }),
  );
  expect(await run(byHand)).toMatchObject({
    status: "failed",
    sources: { jobicy: { status: "failed", problem: "http_404" } },
  });
  expect(requests).toBe(1);
});
