import type { WorkflowStep } from "cloudflare:workers";
import { createCore, randomIds, systemClock } from "@jobdash/core";
import { createDb } from "@jobdash/db/client";
import type { Adapter } from "./adapters/adapter";
import { adapters } from "./adapters/index";
import type { parseEnv } from "./env";
import { createHttp, type Http, problemOf, retryDelay } from "./http";

type IngestEnv = ReturnType<typeof parseEnv>;
type Run = { env: IngestEnv; step: WorkflowStep; runId: number };

/** Built in every step: a client can't be kept while the Workflow sleeps. */
const ingestIn = (env: IngestEnv) =>
  createCore({
    db: createDb(env.DB),
    files: env.FILES,
    clock: systemClock,
    ids: randomIds,
  }).system().ingest;

/** One daily run: every source side by side, and one that fails costs only itself (ADR 0016). */
export async function runIngest(
  env: IngestEnv,
  step: WorkflowStep,
  { instanceId, trigger }: { instanceId: string; trigger: "cron" | "manual" },
) {
  const started = await step.do("start run", () =>
    ingestIn(env).startRun({
      instanceId,
      trigger,
      sources: adapters.map(({ key, limits }) => ({
        key,
        adapter: key,
        // The recorded pages can be read as often as we like.
        ...(env.APP_ENV === "production" && { minutesBetweenRuns: limits.minutesBetweenRuns }),
      })),
    }),
  );
  if (!started.ok) return { status: started.error.code };
  const { runId, sourceKeys, restingKeys } = started.value;

  const reports = await Promise.all(
    adapters
      .filter(({ key }) => sourceKeys.includes(key))
      .map(async (adapter) => [adapter.key, await runSource({ env, step, runId }, adapter)]),
  );
  const status = await step.do("finish run", () => ingestIn(env).finishRun(runId));
  const resting = restingKeys.map((key) => [key, { status: "resting" }] as const);
  return {
    // So that a run which asked nobody can't pass for one that worked.
    status: sourceKeys.length > 0 ? status : "nothing_read",
    sources: Object.fromEntries([...reports, ...resting]) as Record<string, unknown>,
  };
}

async function runSource(run: Run, adapter: Adapter) {
  const { checkOpen, closeAfterMissedRuns } = adapter;
  const counts = { fetched: 0, new: 0, updated: 0, invalid: 0 };
  const checked = { closed: [] as string[], open: [] as string[] };
  let problem: string | null = null;
  try {
    let cursor: string | null = null;
    let page = 1;
    do {
      const result: Awaited<ReturnType<typeof savePage>> = await savePage(
        run,
        adapter,
        page++,
        cursor,
      );
      counts.fetched += result.fetched;
      counts.new += result.new;
      counts.updated += result.updated;
      counts.invalid += result.invalid;
      cursor = result.next;
    } while (cursor);
    if (checkOpen) {
      const unseen = await run.step.do(`${adapter.key}: unseen`, () =>
        ingestIn(run.env).unseenPostings({ sourceKey: adapter.key, runId: run.runId }),
      );
      for (let from = 0, check = 1; from < unseen.length; from += checkOpen.idsPerRequest) {
        const ids = unseen.slice(from, from + checkOpen.idsPerRequest);
        const answer = await askSource(run, adapter, `check-${check++}`, (http) =>
          checkOpen.ask(ids, http),
        );
        checked.closed.push(...answer.closed);
        checked.open.push(...answer.open);
      }
    }
  } catch (error) {
    problem = problemOf(error);
    console.error(`${adapter.key} stopped: ${problem}`, error);
  }
  const status = await run.step.do(`${adapter.key}: finish`, () =>
    ingestIn(run.env).finishSource({
      runId: run.runId,
      sourceKey: adapter.key,
      counts,
      problem,
      closeAfterMissedRuns,
      checked: checkOpen ? { ...checked, closeReason: checkOpen.closeReason } : null,
    }),
  );
  return { status, ...counts, ...(problem && { problem }) };
}

/** One request to a source, in a step of its own that is repeated when it can pass. */
const askSource = <T extends Rpc.Serializable<T>>(
  { env, step, runId }: Run,
  { key, limits, recorded }: Adapter,
  name: string,
  ask: (http: Http) => Promise<T>,
) =>
  step.do(`${key}: ${name}`, { retries: { limit: 3, delay: retryDelay } }, () =>
    ask(
      createHttp({
        clock: systemClock,
        appUrl: env.APP_URL,
        files: env.FILES,
        rawKey: `raw/${key}/${runId}/${name}`,
        takeRequest: () =>
          ingestIn(env).takeRequest({ sourceKey: key, perDay: limits.requestsPerDay }),
        // Only production reads the live sources, so real postings stay out of everything else.
        send:
          env.APP_ENV === "production"
            ? (url, init) => fetch(url, init)
            : (url) => Promise.resolve(recorded(new URL(url), systemClock.now())),
      }),
    ),
  );

/** Reads and saves in one step, because a step's result is too small for a page of descriptions. */
const savePage = (run: Run, adapter: Adapter, page: number, cursor: string | null) =>
  askSource(run, adapter, `page-${page}`, async (http) => {
    const { postings, invalid, skipped, next } = await adapter.fetchPage(cursor, http);
    const saved = await ingestIn(run.env).savePostings({
      runId: run.runId,
      sourceKey: adapter.key,
      postings,
    });
    return { ...saved, invalid, next, fetched: postings.length + invalid + skipped };
  });
