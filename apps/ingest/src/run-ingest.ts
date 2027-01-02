import type { WorkflowStep } from "cloudflare:workers";
import {
  createCore,
  noModels,
  randomIds,
  rawFolderOf,
  STAT_SCOPES,
  systemClock,
} from "@jobdash/core";
import { createDb } from "@jobdash/db/client";
import { companies } from "../config/companies";
import { fictionalCompanies } from "../config/fictional-companies";
import type { Adapter } from "./adapters/adapter";
import { boardsOf } from "./adapters/boards";
import { adapters } from "./adapters/index";
import type { parseEnv } from "./env";
import { asFinal, createHttp, type Http, problemOf, retryDelay } from "./http";

type IngestEnv = ReturnType<typeof parseEnv>;
type Run = { env: IngestEnv; step: WorkflowStep; runId: number };

/** Built in every step: a client can't be kept while the Workflow sleeps. */
const systemIn = (env: IngestEnv) =>
  createCore({
    db: createDb(env.DB),
    files: env.FILES,
    clock: systemClock,
    ids: randomIds,
    models: noModels,
  }).system();
const ingestIn = (env: IngestEnv) => systemIn(env).ingest;

/** Every source a run covers: the feeds, and the boards of the companies on the list. */
export const sourcesIn = (appEnv: IngestEnv["APP_ENV"]) => [
  ...adapters,
  ...boardsOf(appEnv === "production" ? companies : fictionalCompanies),
];

/** Longer than a purge that has died can hold a run back. */
const WAITS_FOR_PURGE = 15;

/**
 * One daily run: the sources side by side, and one that fails costs only itself (ADR 0016). The boards
 * of one ATS follow each other, so that it never gets two requests at once (ADR 0019).
 */
export async function runIngest(
  env: IngestEnv,
  step: WorkflowStep,
  { instanceId, trigger }: { instanceId: string; trigger: "cron" | "manual" },
) {
  const sources = sourcesIn(env.APP_ENV);
  const start = () =>
    ingestIn(env).startRun({
      instanceId,
      trigger,
      sources: sources.map(({ key, board, limits }) => ({
        key,
        adapter: board?.ats ?? key,
        ...(board && { name: board.company }),
        // The recorded pages can be read as often as we like.
        ...(env.APP_ENV === "production" && { minutesBetweenRuns: limits.minutesBetweenRuns }),
      })),
    });
  let started = await step.do("start run", start);
  // A purge takes a few minutes at most. Without the wait, it could cost the day its run.
  for (let n = 1; !started.ok && started.error.code === "purging" && n <= WAITS_FOR_PURGE; n++) {
    await step.sleep(`wait for the purge: ${n}`, "1 minute");
    started = await step.do(`start run: ${n}`, start);
  }
  if (!started.ok) return { status: started.error.code };
  const { runId, sourceKeys, restingKeys } = started.value;

  // Before the sources: a posting that is up to date by then doesn't count as changed.
  const salariesRead = await readSalaries(env, step);
  const queues = Map.groupBy(
    sources.filter(({ key }) => sourceKeys.includes(key)),
    ({ key, board }) => board?.ats ?? key,
  );
  const reports = await Promise.all(
    [...queues.values()].map(async (queue) => {
      const done: [string, unknown][] = [];
      for (const adapter of queue)
        done.push([adapter.key, await runSource({ env, step, runId }, adapter)]);
      return done;
    }),
  );
  const skillsRead = await readSkills(env, step);
  // Before the run is over, so that no other run and no purge is at work.
  const aggregated = await aggregate(env, step);
  const rolledUp = await rollUp(env, step);
  const pruned = await prune(env, step);
  const status = await step.do("finish run", () =>
    ingestIn(env).finishRun(runId, { isAggregated: aggregated !== null }),
  );
  // Those asked for while this run was going, and any that stopped halfway.
  const purged = await purgeSources(env, step);
  const guests = await deleteAwayGuests(env, step);
  const resting = restingKeys.map((key) => [key, { status: "resting" }] as const);
  return {
    // So that a run which asked nobody can't pass for one that worked.
    status: sourceKeys.length > 0 ? status : "nothing_read",
    sources: Object.fromEntries([...reports.flat(), ...resting]) as Record<string, unknown>,
    salariesRead,
    skillsRead,
    aggregated,
    rolledUp,
    pruned,
    purged,
    guests,
  };
}

/**
 * Does every purge that the owner has asked for, and gives how many postings each deleted. "waiting"
 * means that a run is going, which does it at its end. The next run goes on with one that failed.
 */
export async function purgeSources(env: IngestEnv, step: WorkflowStep) {
  const purged: Record<string, number | "waiting" | "failed"> = {};
  try {
    for (const key of await step.do("purges to do", () => ingestIn(env).purgesToDo()))
      purged[key] = await purgeSource(env, step, key);
  } catch (error) {
    console.error("The purges couldn't be read", error);
    return null;
  }
  // A job that is shown from another source now has another text.
  if (Object.values(purged).some((result) => typeof result === "number"))
    await readSkills(env, step, "skills after the purge");
  return purged;
}

async function purgeSource(env: IngestEnv, step: WorkflowStep, sourceKey: string) {
  let postings = 0;
  try {
    for (let part = 1; ; part++) {
      const done = await step.do(`purge ${sourceKey}: ${part}`, () =>
        ingestIn(env).purgeSource({ sourceKey }),
      );
      postings += done.postings;
      if (done.state === "waiting") return done.state;
      if (done.state === "done") return postings;
    }
  } catch (error) {
    console.error(`The purge of ${sourceKey} stopped`, error);
    return "failed";
  }
}

/**
 * Works out the market insights of today, and of every day that is still missing (ADR 0025). Gives those
 * days. When it fails, the jobs stand, the page stays with the last complete day and the next run goes on.
 */
async function aggregate(env: IngestEnv, step: WorkflowStep) {
  // D1 refuses work for ten seconds after too much of it, so more tries than elsewhere (ADR 0025).
  const options = { retries: { limit: 4, delay: "10 seconds", backoff: "exponential" } } as const;
  try {
    const days = await step.do("insights: days", options, () => ingestIn(env).daysToAggregate());
    for (const day of days) {
      await step.do(`insights ${day}: open`, options, () => ingestIn(env).openDay(day));
      for (const scope of STAT_SCOPES)
        await step.do(`insights ${day}: ${scope}`, options, () =>
          ingestIn(env).aggregateScope({ day, scope }),
        );
      await step.do(`insights ${day}: salaries`, options, () =>
        ingestIn(env).aggregateSalaries(day),
      );
      await step.do(`insights ${day}: close`, options, () => ingestIn(env).closeDay(day));
    }
    return days;
  } catch (error) {
    console.error("The insights stopped", error);
    return null;
  }
}

/**
 * Keeps the market insights of weeks older than 90 days by the week only (ADR 0025). Gives their Mondays.
 * When it fails, nothing is lost: the next run goes on.
 */
async function rollUp(env: IngestEnv, step: WorkflowStep) {
  const options = { retries: { limit: 4, delay: "10 seconds", backoff: "exponential" } } as const;
  try {
    const weeks = await step.do("insights: weeks", options, () => ingestIn(env).weeksToRollUp());
    for (const monday of weeks)
      await step.do(`insights: week of ${monday}`, options, () => ingestIn(env).rollUpWeek(monday));
    return weeks;
  } catch (error) {
    console.error("The weekly insights stopped", error);
    return null;
  }
}

/** Deletes what we no longer keep (ADR 0016). When it fails, the run stands and the next one goes on. */
async function prune(env: IngestEnv, step: WorkflowStep) {
  const pruned = { descriptions: 0, postings: 0, runs: 0 };
  try {
    for (let part = 1; ; part++) {
      const done = await step.do(
        `prune: ${part}`,
        { retries: { limit: 2, delay: "10 seconds" } },
        () => ingestIn(env).prune(),
      );
      pruned.descriptions += done.descriptions;
      pruned.postings += done.postings;
      pruned.runs += done.runs;
      if (done.isDone) return pruned;
    }
  } catch (error) {
    console.error("The pruning stopped", error);
    return null;
  }
}

/** Housekeeping (ADR 0023). The run is finished and saved by now, so a failure here costs it nothing. */
async function deleteAwayGuests(env: IngestEnv, step: WorkflowStep) {
  try {
    return await step.do(
      "housekeeping: guests",
      { retries: { limit: 2, delay: "10 seconds" } },
      () => systemIn(env).users.expireGuests(),
    );
  } catch (error) {
    console.error("The housekeeping step stopped", error);
    return null;
  }
}

/**
 * Reads the salaries again when the parser or the rates have changed (ADR 0025). Gives how many postings it
 * read. Null when that failed: the sources bring their own up to date, and the next run goes on.
 */
async function readSalaries(env: IngestEnv, step: WorkflowStep) {
  let read = 0;
  let after: number | null = null;
  try {
    for (let part = 1; part === 1 || after !== null; part++) {
      const from: number | null = after;
      const done: { read: number; next: number | null } = await step.do(`salaries: ${part}`, () =>
        ingestIn(env).readSalaries({ after: from }),
      );
      read += done.read;
      after = done.next;
    }
    return read;
  } catch (error) {
    console.error("The salary step stopped", error);
    return null;
  }
}

/** How many jobs got their skills. Null when that failed: the sync stands, and the next run goes on. */
async function readSkills(env: IngestEnv, step: WorkflowStep, name = "skills") {
  let read = 0;
  let after: number | null = null;
  try {
    for (let batch = 1; batch === 1 || after !== null; batch++) {
      const from: number | null = after;
      const done: { read: number; next: number | null } = await step.do(`${name}: ${batch}`, () =>
        ingestIn(env).extractSkills({ after: from }),
      );
      read += done.read;
      after = done.next;
    }
    return read;
  } catch (error) {
    console.error("The dictionary step stopped", error);
    return null;
  }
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
        rawKey: `${rawFolderOf(key)}${runId}/${name}`,
        takeRequest: () =>
          ingestIn(env).takeRequest({ sourceKey: key, perDay: limits.requestsPerDay }),
        // Only production reads the live sources, so real postings stay out of everything else.
        send:
          env.APP_ENV === "production"
            ? (url, init) => fetch(url, init)
            : (url) => Promise.resolve(recorded(new URL(url), systemClock.now())),
      }),
    ).catch((error: unknown) => {
      throw asFinal(error);
    }),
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
