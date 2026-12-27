/**
 * Fails when a fixture contains the name, the website or the board of a real company on the company
 * list: `pnpm check:fixtures`. The repo is public, and fixtures are fictional (ADR 0024).
 */
import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { companies } from "../apps/ingest/config/companies.ts";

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
/** As a word of its own, also inside an address or a longer name with other marks around it. */
const wordsOf = ({ name, domain, slug }: (typeof companies)[number]) =>
  new RegExp(
    `(?<![\\p{L}\\p{N}])(${[name, domain, slug].map(escaped).join("|")})(?![\\p{L}\\p{N}])`,
    "iu",
  );

const found = files.flatMap((file) => {
  const text = readFileSync(join(root, file), "utf8");
  return companies
    .filter((company) => wordsOf(company).test(text))
    .map(({ name }) => `${file.replaceAll("\\", "/")}: names ${name}`);
});

if (found.length > 0) {
  console.error(`Real companies in fixtures:\n${found.join("\n")}`);
  process.exitCode = 1;
} else console.log(`No company of the list in ${files.length} fixtures`);
