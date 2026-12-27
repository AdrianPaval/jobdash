import { env } from "cloudflare:workers";
import { http as msw, HttpResponse } from "msw";
import { expect, test } from "vitest";
import { problemOf, retryDelay } from "./http";
import { network, testHttp } from "./testing/network";

const FEED = "https://source.example/feed";

const failure = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    return error as Error;
  }
  throw new Error("It didn't fail");
};
/** How long the Workflow waits before the next attempt after this answer. */
const waitAfter = async (status: number, headers: Record<string, string> = {}, attempt = 1) => {
  network.use(msw.get(FEED, () => new HttpResponse(null, { status, headers })));
  const error = await failure(testHttp().getJson(FEED));
  return { name: error.name, wait: retryDelay({ ctx: { attempt }, error }) };
};

test("says who is asking, without personal details", async () => {
  let agent: string | null = null;
  network.use(
    msw.get(FEED, ({ request }) => {
      agent = request.headers.get("User-Agent");
      return HttpResponse.json([]);
    }),
  );
  await testHttp().getJson(FEED);
  expect(agent).toBe("JobDashboard/1.0 (+https://app.example)");
});

test("keeps a gzipped copy of the raw answer", async () => {
  network.use(msw.get(FEED, () => HttpResponse.text('{"jobs": [1]}')));
  const rawKey = "raw/source/12/3.json.gz";
  expect(await testHttp({ rawKey }).getJson(FEED)).toEqual({ jobs: [1] });
  const copy = await env.FILES.get(rawKey);
  const text = new Response(copy?.body.pipeThrough(new DecompressionStream("gzip"))).text();
  expect(await text).toBe('{"jobs": [1]}');
});

test("waits as long as Retry-After asks, in seconds or until a date", async () => {
  expect((await waitAfter(429, { "Retry-After": "120" })).wait).toBe(120_000);
  const inTwoMinutes = new Date(Date.now() + 120_000).toUTCString();
  const { wait } = await waitAfter(503, { "Retry-After": inTwoMinutes });
  expect(wait).toBeGreaterThan(110_000);
  expect(wait).toBeLessThanOrEqual(120_000);
});

test("waits longer each time when there is no Retry-After", async () => {
  expect((await waitAfter(500)).wait).toBe(10_000);
  expect((await waitAfter(500, {}, 2)).wait).toBe(20_000);
  expect((await waitAfter(500, {}, 3)).wait).toBe(40_000);
});

test("gives up at once when trying again is pointless, or the wait is over 15 minutes", async () => {
  expect((await waitAfter(404)).name).toBe("NonRetryableError");
  expect((await waitAfter(429, { "Retry-After": "3600" })).name).toBe("NonRetryableError");
  expect((await waitAfter(429)).name).not.toBe("NonRetryableError");
});

test("makes no request once the day's budget is spent", async () => {
  let requests = 0;
  network.use(
    msw.get(FEED, () => {
      requests++;
      return HttpResponse.json([]);
    }),
  );
  const error = await failure(
    testHttp({ takeRequest: () => Promise.resolve(false) }).getJson(FEED),
  );
  expect([error.name, problemOf(error), requests]).toEqual([
    "NonRetryableError",
    "budget_spent",
    0,
  ]);
});

test("a problem is a code, never a text from the source or the database", async () => {
  network.use(msw.get(FEED, () => HttpResponse.text("<html>Busy</html>")));
  expect(problemOf(await failure(testHttp().getJson(FEED)))).toBe("not_json");
  expect(problemOf(new Error("D1_ERROR: someone@example.com"))).toBe("unexpected");
});
