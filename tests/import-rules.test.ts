import assert from "node:assert/strict";
import { test } from "node:test";
import { ESLint } from "eslint";

const eslint = new ESLint();

/** Lints one import as if it stood in the given file, and says whether the import rule refused it. */
async function isRefused(file: string, specifier: string) {
  const code = `import * as target from "${specifier}";\nexport const used = target;\n`;
  const [result] = await eslint.lintText(code, { filePath: file });
  assert.ok(result && !result.messages.some((message) => message.fatal), "the file must parse");
  return result.messages.some((message) => message.ruleId === "no-restricted-imports");
}

const ROUTE = "apps/web/src/app/jobs/page.tsx";
const WORKFLOW = "apps/ingest/src/workflow.ts";
const CORE = "packages/core/src/health/index.ts";
const DB = "packages/db/src/client.ts";

const REFUSED: [string, string, string][] = [
  ["a deep import into core", ROUTE, "@jobdash/core/src/health/index"],
  ["a deep import into db", ROUTE, "@jobdash/db/src/client"],
  ["the database tables in an app", ROUTE, "@jobdash/db/schema"],
  ["the database tables in an app", WORKFLOW, "@jobdash/db/schema"],
  ["Drizzle in an app", ROUTE, "drizzle-orm"],
  ["a Drizzle subpath in an app", WORKFLOW, "drizzle-orm/d1"],
  ["a relative path around the packages", ROUTE, "../../../../../packages/db/src/client"],
  ["an app inside core", CORE, "@jobdash/web"],
  ["core inside db", DB, "@jobdash/core"],
  ["a deep import into db from core", CORE, "@jobdash/db/src/schema/ingest"],
];
for (const [what, file, specifier] of REFUSED) {
  test(`refuses ${what}: "${specifier}" in ${file}`, async () => {
    assert.equal(await isRefused(file, specifier), true);
  });
}

const ALLOWED: [string, string, string][] = [
  ["core in an app", ROUTE, "@jobdash/core"],
  ["core's schemas in an app", WORKFLOW, "@jobdash/core/schemas"],
  ["the database client factory in an app", ROUTE, "@jobdash/db/client"],
  ["the database tables in core", CORE, "@jobdash/db/schema"],
  ["Drizzle in core", CORE, "drizzle-orm"],
  ["Drizzle in db", DB, "drizzle-orm/d1"],
];
for (const [what, file, specifier] of ALLOWED) {
  test(`allows ${what}: "${specifier}" in ${file}`, async () => {
    assert.equal(await isRefused(file, specifier), false);
  });
}
