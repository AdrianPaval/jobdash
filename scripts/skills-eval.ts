/**
 * Scores the skill dictionary against the hand-labelled postings (ADR 0017): `pnpm skills:eval`. Fails
 * when a score falls more than 2 points below `baseline.json` (ADR 0024). `--write-baseline` saves the
 * scores as the new baseline: do that in the pull request that improves them.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import "./bundler-imports.ts";

const { SEED } = await import("../packages/db/seed/index.ts");
const { createDictionary, findMentions } = await import("../packages/core/src/skills/match.ts");
const { parseTaxonomy } = await import("../packages/core/src/skills/taxonomy.ts");

const LANGUAGES = ["en", "it"] as const;
const GROUPS = ["all", ...LANGUAGES] as const;
const METRICS = ["precision", "recall"] as const;
const ALLOWED_DROP = 2;

const postingSchema = z.object({
  id: z.string(),
  title: z.string(),
  text: z.array(z.string()),
  /** Slugs of the skills the posting asks for. */
  skills: z.array(z.string()),
});
const scoreSchema = z.object({ precision: z.number(), recall: z.number() });
const baselineSchema = z.object({ all: scoreSchema, en: scoreSchema, it: scoreSchema });

const args = process.argv.slice(2);
const folder = args.find((arg) => !arg.startsWith("--")) ?? "packages/core/src/skills/fixtures";
const baselineFile = join(folder, "baseline.json");
const readJson = (file: string): unknown => JSON.parse(readFileSync(file, "utf8"));

const { skills } = parseTaxonomy(SEED);
const slugs = new Set(skills.map(({ slug }) => slug));
const dictionary = createDictionary(
  skills.flatMap(({ slug, aliases }) => aliases.map((alias) => ({ ...alias, id: slug }))),
);

const problems: string[] = [];
const results = LANGUAGES.flatMap((language) =>
  z
    .array(postingSchema)
    .parse(readJson(join(folder, `${language}.json`)))
    .map(({ id, title, text, skills: labels }) => {
      for (const label of labels)
        if (!slugs.has(label)) problems.push(`${id}: "${label}" is no skill of the seed lists`);
      const found = findMentions(dictionary, [title, ...text].join("\n")).map((one) => one.id);
      return {
        id,
        language,
        right: found.filter((slug) => labels.includes(slug)).length,
        wrong: found.filter((slug) => !labels.includes(slug)),
        missed: labels.filter((slug) => !found.includes(slug)),
      };
    }),
);
if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}

for (const { id, wrong, missed } of results) {
  const parts = [
    missed.length > 0 && `missed ${missed.join(", ")}`,
    wrong.length > 0 && `wrong ${wrong.join(", ")}`,
  ].filter(Boolean);
  if (parts.length > 0) console.log(`${id}: ${parts.join(", ")}`);
}

const percent = (part: number, whole: number) =>
  whole === 0 ? 100 : Math.round((part / whole) * 1000) / 10;
/** Counts over all the postings of a group together, so a long one weighs more than a short one. */
function scoreOf(group: (typeof GROUPS)[number]) {
  const ofGroup = results.filter(({ language }) => group === "all" || group === language);
  const sum = (count: (result: (typeof results)[number]) => number) =>
    ofGroup.reduce((total, result) => total + count(result), 0);
  const right = sum((result) => result.right);
  return {
    precision: percent(right, right + sum(({ wrong }) => wrong.length)),
    recall: percent(right, right + sum(({ missed }) => missed.length)),
  };
}
const scores = { all: scoreOf("all"), en: scoreOf("en"), it: scoreOf("it") };
console.log(`\n${results.length} postings  precision  recall`);
for (const group of GROUPS) {
  const [precision, recall] = METRICS.map((metric) => scores[group][metric].toFixed(1).padStart(9));
  console.log(`${group.padEnd(12)} ${precision} ${recall}`);
}

if (args.includes("--write-baseline")) {
  writeFileSync(baselineFile, `${JSON.stringify(scores, null, 2)}\n`);
  console.log(`\nWrote ${baselineFile}`);
} else if (!existsSync(baselineFile)) {
  console.error("\nThere is no baseline.json, so nothing was compared");
  process.exitCode = 1;
} else {
  const baseline = baselineSchema.parse(readJson(baselineFile));
  for (const group of GROUPS)
    for (const metric of METRICS) {
      const [before, now] = [baseline[group][metric], scores[group][metric]];
      // In tenths, because 52.1 - 50 isn't quite 2.1.
      if (Math.round((before - now) * 10) <= ALLOWED_DROP * 10) continue;
      console.error(`${group} ${metric} fell from ${before.toFixed(1)} to ${now.toFixed(1)}`);
      process.exitCode = 1;
    }
}
