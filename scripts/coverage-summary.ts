/** Prints the coverage of the last `pnpm test:coverage` as a table for the CI job summary. */
import { readFileSync } from "node:fs";
import { z } from "zod";

const part = z.object({ covered: z.number(), total: z.number() });
const file = z.object({ statements: part, branches: part, functions: part, lines: part });
type Counts = z.infer<typeof file>;
const KINDS = ["statements", "branches", "functions", "lines"] as const;

const report = z
  .record(z.string(), file)
  .parse(JSON.parse(readFileSync("coverage/coverage-summary.json", "utf8")));

const workspaces = new Map<string, Counts[]>();
for (const [path, counts] of Object.entries(report)) {
  const name =
    path === "total"
      ? "**Total**"
      : /(apps|packages)[\\/][^\\/]+/.exec(path)?.[0].replace("\\", "/");
  if (name) workspaces.set(name, [...(workspaces.get(name) ?? []), counts]);
}

function percent(files: Counts[], kind: (typeof KINDS)[number]) {
  const sum = (key: "covered" | "total") => files.reduce((n, counts) => n + counts[kind][key], 0);
  return sum("total") === 0 ? "–" : `${((100 * sum("covered")) / sum("total")).toFixed(1)}%`;
}

console.log(`### Test coverage\n\n| Workspace | ${KINDS.join(" | ")} |\n|---|---|---|---|---|`);
for (const [name, files] of [...workspaces].sort(([a], [b]) => b.localeCompare(a)).reverse())
  console.log(`| ${name} | ${KINDS.map((kind) => percent(files, kind)).join(" | ")} |`);
console.log("\nVitest only: the journeys aren't counted. No threshold gates a merge (ADR 0024).");
