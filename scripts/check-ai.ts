/**
 * Runs the AI check in the preview ingest Workflow and prints its result:
 * `pnpm check:ai [--route gateway|direct] [--only anthropic|openai] [--resume <id>]`. Makes real calls, for less than a cent.
 * A batch usually takes minutes but may take hours: `--resume` picks up a run that is still going.
 */
import { parseArgs } from "node:util";
import { z } from "zod";
import { workflowRuns } from "./workflow-runs.ts";

const WORKFLOW = "jobdash-ingest-preview";
const POLL_MS = 30_000;
const GIVE_UP_MS = 50 * 60_000;

const { values: options } = parseArgs({
  options: {
    route: { type: "string", default: "gateway" },
    only: { type: "string" },
    resume: { type: "string" },
  },
});
const route = z.enum(["gateway", "direct"]).parse(options.route);
const providers = options.only
  ? [z.enum(["anthropic", "openai"]).parse(options.only)]
  : ["anthropic", "openai"];

const runs = workflowRuns(WORKFLOW);
const id = options.resume ?? `ai-check-${Date.now()}`;
if (!options.resume) runs.start(id, { kind: "ai-check", route, providers });
console.log(`Run ${id}`);

const run = await runs.waitFor(id, { pollMs: POLL_MS, giveUpMs: GIVE_UP_MS });

console.log(run.status);
console.log(JSON.stringify(run.output, null, 2));
if (run.status !== "complete") {
  console.error(`Not finished. Look again with: pnpm check:ai --resume ${id}`);
  process.exitCode = 1;
} else if (/"ok": ?false/.test(JSON.stringify(run.output))) process.exitCode = 1;
