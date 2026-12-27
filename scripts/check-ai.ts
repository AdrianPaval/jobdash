/**
 * Runs the AI check in the preview ingest Workflow and prints its result:
 * `pnpm check:ai [--route gateway|direct] [--only anthropic|openai] [--resume <id>]`. Makes real calls, for less than a cent.
 * A batch usually takes minutes but may take hours: `--resume` picks up a run that is still going.
 */
import { spawnSync } from "node:child_process";
import { parseArgs } from "node:util";
import { z } from "zod";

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

function wrangler(...args: string[]): string {
  const { status, stdout } = spawnSync(
    process.execPath,
    ["node_modules/wrangler/bin/wrangler.js", "workflows", ...args],
    { encoding: "utf8", env: { ...process.env, WRANGLER_SEND_METRICS: "false" } },
  );
  // Wrangler's own message can hold the account's details, and CI logs are public.
  if (status !== 0) throw new Error(`wrangler workflows ${args[0]} failed`);
  return stdout;
}

const instanceSchema = z.object({ status: z.string(), output: z.unknown().optional() });
function describe(id: string) {
  const stdout = wrangler("instances", "describe", WORKFLOW, id, "--json");
  try {
    return instanceSchema.parse(JSON.parse(stdout.slice(stdout.indexOf("{"))));
  } catch {
    // The error would quote Wrangler's output.
    throw new Error("Wrangler's answer has changed shape");
  }
}

const id = options.resume ?? `ai-check-${Date.now()}`;
if (!options.resume)
  wrangler("trigger", WORKFLOW, JSON.stringify({ kind: "ai-check", route, providers }), "--id", id);
console.log(`Run ${id}`);

const deadline = Date.now() + GIVE_UP_MS;
let run = describe(id);
while (!["complete", "errored", "terminated"].includes(run.status) && Date.now() < deadline) {
  await new Promise((done) => setTimeout(done, POLL_MS));
  run = describe(id);
}

console.log(run.status);
console.log(JSON.stringify(run.output, null, 2));
if (run.status !== "complete") {
  console.error(`Not finished. Look again with: pnpm check:ai --resume ${id}`);
  process.exitCode = 1;
} else if (/"ok": ?false/.test(JSON.stringify(run.output))) process.exitCode = 1;
