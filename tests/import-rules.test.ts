import assert from "node:assert/strict";
import { test } from "node:test";
import { ESLint } from "eslint";

const eslint = new ESLint();

/** Lints code as if it stood in the given file, and says whether the import rule refused it. */
async function isCodeRefused(file: string, code: string) {
  const [result] = await eslint.lintText(code, { filePath: file });
  assert.ok(result && !result.messages.some((message) => message.fatal), "the file must parse");
  return result.messages.some((message) => message.ruleId === "jobdash/import-boundaries");
}

const isRefused = (file: string, specifier: string) =>
  isCodeRefused(file, `import * as target from "${specifier}";\nexport const used = target;\n`);

const ROUTE = "apps/web/src/app/jobs/page.tsx";
const WORKFLOW = "apps/ingest/src/workflow.ts";
const CORE = "packages/core/src/health/index.ts";
const DB = "packages/db/src/client.ts";
const COMPONENT = "apps/web/src/features/jobs/components/job-row.tsx";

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
  ["a relative path from core into db", CORE, "../../../db/src/client"],
  ["a relative path from db into core", DB, "../../core/src/index"],
  ["a relative path between apps", WORKFLOW, "../../web/src/env"],
  ["core's server entry in a component", COMPONENT, "@jobdash/core"],
  ["the database client in a component", COMPONENT, "@jobdash/db/client"],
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
  ["core's schemas in a component", COMPONENT, "@jobdash/core/schemas"],
  ["a module named like an app, inside the same workspace", CORE, "../ingest/schemas"],
];
for (const [what, file, specifier] of ALLOWED) {
  test(`allows ${what}: "${specifier}" in ${file}`, async () => {
    assert.equal(await isRefused(file, specifier), false);
  });
}

const OTHER_FORMS: [string, string, string, boolean][] = [
  ["a dynamic import of Drizzle", ROUTE, `export const load = () => import("drizzle-orm");`, true],
  ["a re-export of the tables", ROUTE, `export * from "@jobdash/db/schema";`, true],
  ["a named re-export of the tables", ROUTE, `export { a } from "@jobdash/db/schema";`, true],
  [
    "core's server entry in a client file",
    ROUTE,
    `"use client";\nimport { createCore } from "@jobdash/core";\nexport const used = createCore;`,
    true,
  ],
  [
    "core's types in a client file",
    ROUTE,
    `"use client";\nimport type { Core } from "@jobdash/core";\nexport type Used = Core;`,
    false,
  ],
];
for (const [what, file, code, refused] of OTHER_FORMS) {
  test(`${refused ? "refuses" : "allows"} ${what}`, async () => {
    assert.equal(await isCodeRefused(file, code), refused);
  });
}
