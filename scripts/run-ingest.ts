/**
 * Starts an ingest run and prints its result: `pnpm ingest:run --env <local|preview|prod>`. Only
 * production reads the live sources; the others read the recorded fixtures. `local` needs `pnpm dev`.
 */
import { parseArgs } from "node:util";
import { z } from "zod";
import { workflowRuns } from "./workflow-runs.ts";

const TARGETS: Record<string, [string, string[]]> = {
  local: ["jobdash-ingest", ["--local", "--port", "8788"]],
  preview: ["jobdash-ingest-preview", []],
  prod: ["jobdash-ingest", []],
};
const { values: options } = parseArgs({ options: { env: { type: "string" } } });
const target = TARGETS[options.env ?? ""];
if (!target) {
  console.error("Usage: pnpm ingest:run --env <local|preview|prod>");
  process.exit(1);
}

const runs = workflowRuns(...target);
const id = `manual-${Date.now()}`;
runs.start(id, { kind: "run", trigger: "manual" });
console.log(`Run ${id}`);
const run = await runs.waitFor(id, { pollMs: 5_000, giveUpMs: 15 * 60_000 });
console.log(run.status);
console.log(JSON.stringify(run.output, null, 2));
const output = z.object({ status: z.string() }).safeParse(run.output);
if (run.status !== "complete" || output.data?.status !== "ok") process.exitCode = 1;
