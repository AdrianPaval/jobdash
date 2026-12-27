import type { WorkflowStep } from "cloudflare:workers";
import { createCore, randomIds, systemClock } from "@jobdash/core";
import { createDb } from "@jobdash/db/client";
import type { Adapter } from "./adapters/adapter";
import { adapters } from "./adapters/index";
import type { parseEnv } from "./env";
import { createHttp, problemOf, retryDelay } from "./http";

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
  const counts = { fetched: 0, new: 0, updated: 0, invalid: 0 };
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
    }),
  );
  return { status, ...counts, ...(problem && { problem }) };
}

/** Reads and saves in one step, because a step's result is too small for a page of descriptions. */
const savePage = (
  { env, step, runId }: Run,
  { key, limits, fetchPage, recorded }: Adapter,
  page: number,
  cursor: string | null,
) =>
  step.do(`${key}: page ${page}`, { retries: { limit: 3, delay: retryDelay } }, async () => {
    const ingest = ingestIn(env);
    const http = createHttp({
      clock: systemClock,
      appUrl: env.APP_URL,
      files: env.FILES,
      rawKey: `raw/${key}/${runId}/${page}.json.gz`,
      takeRequest: () => ingest.takeRequest({ sourceKey: key, perDay: limits.requestsPerDay }),
      // Only production reads the live sources, so real postings stay out of everything else.
      send:
        env.APP_ENV === "production"
          ? (url, init) => fetch(url, init)
          : (url) => Promise.resolve(Response.json(recorded(new URL(url), systemClock.now()))),
    });
    const { postings, invalid, skipped, next } = await fetchPage(cursor, http);
    const saved = await ingest.savePostings({ runId, sourceKey: key, postings });
    return { ...saved, invalid, next, fetched: postings.length + invalid + skipped };
  });
