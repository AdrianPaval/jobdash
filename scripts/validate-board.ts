/**
 * Checks boards of the company list before they are committed: `pnpm sources:validate-board
 * [<ats>:<slug> …]`, or all of them. One request for each. A board passes when it answers, its jobs are
 * the company's (a slug can belong to another one) and we can read them.
 *
 * `--show` lists what we would keep, for you alone: it is real text. `--file <answer.json>` reads one
 * board's saved answer instead of asking for it.
 */
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { unstable_readConfig as readConfig } from "wrangler";
import type { Http } from "../apps/ingest/src/http.ts";
import { userAgent } from "../apps/ingest/src/user-agent.ts";
import "./bundler-imports.ts";

const { companies } = await import("../apps/ingest/config/companies.ts");
const { MAX_INVALID_SHARE } = await import("../packages/core/src/index.ts");
const { boardsOf } = await import("../apps/ingest/src/adapters/boards.ts");

const { values: options, positionals: keys } = parseArgs({
  allowPositionals: true,
  options: { file: { type: "string" }, show: { type: "boolean", default: false } },
});
const { file } = options;
function stop(message: string): never {
  console.error(message);
  process.exit(1);
}

const boards = boardsOf(companies);
if (boards.length === 0) stop("The company list is empty or can't be read.");
const unknown = keys.filter((key) => !boards.some((board) => board.key === key));
if (unknown.length > 0) stop(`Not on the company list: ${unknown.join(", ")}`);
if (file && keys.length !== 1) stop("Say which board the file is from: <ats>:<slug>");

const { vars } = readConfig({ config: "apps/ingest/wrangler.jsonc" });
async function getJson(url: string): Promise<unknown> {
  if (file) return JSON.parse(readFileSync(file, "utf8")) as unknown;
  const response = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": userAgent(String(vars.APP_URL)) },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`http_${response.status}`);
  return response.json();
}
const http: Http = { getJson, getXml: () => Promise.reject(new Error("No board is XML")) };

const PROBLEMS: Record<string, string> = {
  wrong_company: "it doesn't name the company, or its jobs don't: is it another one's board?",
  unexpected_answer: "the answer isn't a whole board",
  http_404: "there is no such board",
};

/** Null when the board passes. */
async function problemWith({ key, fetchPage }: (typeof boards)[number]) {
  const { postings, invalid, skipped } = await fetchPage(null, http);
  const all = postings.length + invalid + skipped;
  console.log(
    `${key}: ${all} jobs, ${postings.length} to keep, ${skipped} not for us, ${invalid} unreadable`,
  );
  if (options.show)
    for (const { title, category, workMode, locationText } of postings)
      console.log(`  ${category} | ${title} | ${workMode} | ${locationText}`);
  if (all === 0) return "it has no jobs, so nothing shows whose board it is";
  return invalid > all * MAX_INVALID_SHARE ? "too many of its jobs are unreadable" : null;
}

for (const board of boards.filter(({ key }) => keys.length === 0 || keys.includes(key))) {
  const problem = await problemWith(board).catch((error: unknown) => {
    const code = error instanceof Error ? error.message : "unexpected";
    return PROBLEMS[code] ?? code;
  });
  if (!problem) continue;
  console.error(`${board.key} fails: ${problem}`);
  process.exitCode = 1;
}
