/**
 * Fails when a fixture contains the name, the website or the board of a real company on the company
 * list: `pnpm check:fixtures`. The repo is public, and fixtures are fictional (ADR 0024).
 */
import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import "./bundler-imports.ts";
import { companies } from "../apps/ingest/config/companies.ts";

const { SEED } = await import("../packages/db/seed/index.ts");
const { parseTaxonomy } = await import("../packages/core/src/skills/taxonomy.ts");

/** Every recorded answer, the generated catalog, and the companies that stand in for real ones. */
const FIXTURES = [
  "apps/**/fixtures/**/*.*",
  "packages/**/fixtures/**/*.*",
  "packages/core/src/testing/catalog.ts",
  "apps/ingest/config/fictional-companies.ts",
];
const root = process.argv[2] ?? ".";
const files = globSync(FIXTURES, {
  cwd: root,
  exclude: (path) => /node_modules|\.next|\.open-next/.test(path),
});
if (files.length === 0) throw new Error("There are no fixtures here, so nothing was checked");

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** The postings of `skills:eval` keep the words of a skill, and some companies make one. */
const LABELLED_POSTINGS = /[\\/]skills[\\/]fixtures[\\/]/;
const skills = new Set(parseTaxonomy(SEED).skills.map(({ slug }) => slug));
/** As a word of its own, also inside an address or a longer name with other marks around it. */
function namesCompany(file: string, { name, domain, slug }: (typeof companies)[number]) {
  const words = LABELLED_POSTINGS.test(file) && skills.has(slug) ? [domain] : [name, domain, slug];
  return new RegExp(`(?<![\\p{L}\\p{N}])(${words.map(escaped).join("|")})(?![\\p{L}\\p{N}])`, "iu");
}

const found = files.flatMap((file) => {
  const text = readFileSync(join(root, file), "utf8");
  return companies
    .filter((company) => namesCompany(file, company).test(text))
    .map(({ name }) => `${file.replaceAll("\\", "/")}: names ${name}`);
});

if (found.length > 0) {
  console.error(`Real companies in fixtures:\n${found.join("\n")}`);
  process.exitCode = 1;
} else console.log(`No company of the list in ${files.length} fixtures`);
