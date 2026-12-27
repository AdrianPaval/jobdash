import type { NormalizedPosting } from "../ingest/normalized-posting";
import type { TestCore } from "./test-core";

let sources = 0;

/** A source of the test's own, so that no other test's runs count. */
export const newSource = () => `source-${++sources}`;

type Outcome = { invalid?: number; skipped?: number; problem?: string };

/** One whole run of one source, the way the Workflow does it. */
export async function runSource(
  { core, ids, clock }: TestCore,
  sourceKey: string,
  postings: NormalizedPosting[],
  { invalid = 0, skipped = 0, problem }: Outcome = {},
) {
  const { ingest } = core.system();
  const started = await ingest.startRun({
    instanceId: ids.new(),
    trigger: "manual",
    sources: [{ key: sourceKey, adapter: sourceKey }],
  });
  if (!started.ok) throw new Error(started.error.code);
  const { runId } = started.value;
  const saved = await ingest.savePostings({ runId, sourceKey, postings });
  const fetched = postings.length + invalid + skipped;
  clock.advance(5_000);
  const source = await ingest.finishSource({
    runId,
    sourceKey,
    counts: { ...saved, invalid, fetched },
    problem: problem ?? null,
  });
  return { runId, saved, source, run: await ingest.finishRun(runId) };
}
