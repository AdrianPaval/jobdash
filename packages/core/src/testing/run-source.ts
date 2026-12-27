import type { NormalizedPosting } from "../ingest/normalized-posting";
import type { TestCore } from "./test-core";

let sources = 0;

/** A source of the test's own, so that no other test's runs count. */
export const newSource = () => `source-${++sources}`;

type Outcome = {
  invalid?: number;
  skipped?: number;
  problem?: string;
  closeAfterMissedRuns?: number;
  /** What the source answered when it was asked about postings we have open, by their ids there. */
  closed?: string[];
  open?: string[];
};

/** The dictionary step, the way the Workflow repeats it. Gives how many jobs it read. */
export async function extractAllSkills({ core }: TestCore) {
  let read = 0;
  let after: number | null = null;
  do {
    const step: { read: number; next: number | null } = await core
      .system()
      .ingest.extractSkills({ after });
    read += step.read;
    after = step.next;
  } while (after !== null);
  return read;
}

/** One whole run of one source, the way the Workflow does it. */
export async function runSource(
  world: TestCore,
  sourceKey: string,
  postings: NormalizedPosting[],
  outcome: Outcome = {},
) {
  const runId = await startRun(world, [{ key: sourceKey, adapter: sourceKey }]);
  const { saved, source } = await readSource(world, runId, sourceKey, postings, outcome);
  return { runId, saved, source, run: await world.core.system().ingest.finishRun(runId) };
}

/**
 * One whole run whose company list is exactly these boards, by their keys, such as "ashby:fiordo".
 * Each is named after its slug.
 */
export async function runBoards(
  world: TestCore,
  boards: Record<string, NormalizedPosting[] | (Outcome & { postings: NormalizedPosting[] })>,
) {
  const runId = await startRun(
    world,
    Object.keys(boards).map((key) => {
      const [ats = "", slug = ""] = key.split(":");
      return { key, adapter: ats, name: slug };
    }),
  );
  const statuses: Record<string, string> = {};
  for (const [key, board] of Object.entries(boards)) {
    const { postings, ...outcome } = Array.isArray(board) ? { postings: board } : board;
    const read = await readSource(world, runId, key, postings, {
      closeAfterMissedRuns: 2,
      ...outcome,
    });
    statuses[key] = read.source;
  }
  return { runId, statuses, run: await world.core.system().ingest.finishRun(runId) };
}

type Sources = Parameters<ReturnType<TestCore["core"]["system"]>["ingest"]["startRun"]>[0];
async function startRun({ core, ids }: TestCore, sources: Sources["sources"]) {
  const started = await core
    .system()
    .ingest.startRun({ instanceId: ids.new(), trigger: "manual", sources });
  if (!started.ok) throw new Error(started.error.code);
  return started.value.runId;
}

async function readSource(
  { core, clock }: TestCore,
  runId: number,
  sourceKey: string,
  postings: NormalizedPosting[],
  { invalid = 0, skipped = 0, problem, closeAfterMissedRuns, closed = [], open = [] }: Outcome,
) {
  const { ingest } = core.system();
  const saved = await ingest.savePostings({ runId, sourceKey, postings });
  const fetched = postings.length + invalid + skipped;
  clock.advance(5_000);
  const source = await ingest.finishSource({
    runId,
    sourceKey,
    counts: { ...saved, invalid, fetched },
    problem: problem ?? null,
    closeAfterMissedRuns: closeAfterMissedRuns ?? null,
    checked: { closed, open, closeReason: "status_closed" },
  });
  return { saved, source };
}
