import { expect, test } from "vitest";
import { isRefusedBy } from "./testing/lint";

const isCodeRefused = (file: string, code: string) =>
  isRefusedBy("jobdash/import-boundaries", file, code);

const isRefused = (file: string, specifier: string) =>
  isCodeRefused(file, `import * as target from "${specifier}";\nexport const used = target;\n`);

const ROUTE = "apps/web/src/app/jobs/page.tsx";
const WORKFLOW = "apps/ingest/src/workflow.ts";
const CORE = "packages/core/src/health/index.ts";
const DB = "packages/db/src/client.ts";
const COMPONENT = "apps/web/src/features/jobs/components/job-row.tsx";
const CV = "packages/core/src/cv/index.ts";
const JOBS = "packages/core/src/jobs/search.ts";
const SOURCES = "packages/core/src/sources/index.ts";
const INVITES = "packages/core/src/invites/index.ts";
const USERS = "packages/core/src/users/index.ts";
const INGEST = "packages/core/src/ingest/runs.ts";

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
  ["a module's own tables in an app", ROUTE, "@jobdash/db/schema/ingest"],
  ["every table at once in core", CORE, "@jobdash/db/schema"],
  ["another module's user data", JOBS, "@jobdash/db/schema/cv"],
  ["sessions and passwords outside access", JOBS, "@jobdash/db/schema/auth"],
  ["the shared jobs in another module", CV, "@jobdash/db/schema/jobs"],
  ["the search index in another module", CV, "@jobdash/db/schema/job-fts"],
  ["the search index in ingest", INGEST, "@jobdash/db/schema/job-fts"],
  ["another module's preferences", JOBS, "@jobdash/db/schema/account"],
  ["the skills in a module that has none", CORE, "@jobdash/db/schema/skills"],
  ["the insights in another module", JOBS, "@jobdash/db/schema/insights"],
  ["the seed lists in an app", ROUTE, "@jobdash/db/seed"],
  ["the seed lists in an app", WORKFLOW, "@jobdash/db/seed"],
  ["the invites outside their module", USERS, "@jobdash/db/schema/invites"],
  ["sessions and passwords in the invites module", INVITES, "@jobdash/db/schema/auth"],
  ["tables nobody owns yet", JOBS, "@jobdash/db/schema/brand-new"],
  ["another workspace through @/", ROUTE, "@/../../../packages/db/src/schema/auth"],
  ["core's test helpers by path", "packages/core/src/create-core.ts", "./testing/index"],
  ["the app's test helpers", ROUTE, "@/server/auth/testing/accounts"],
  ["user data outside any module", "packages/core/src/create-core.ts", "@jobdash/db/schema/cv"],
  [
    "another module's user data in its test",
    "packages/core/src/jobs/jobs.test.ts",
    "@jobdash/db/schema/cv",
  ],
  ["the root's test set-up in a route", ROUTE, "../../../../../testing/no-internet"],
  ["test helpers in a route", ROUTE, "@jobdash/core/testing"],
  ["test helpers in core", CORE, "@jobdash/core/testing"],
];
for (const [what, file, specifier] of REFUSED) {
  test(`refuses ${what}: "${specifier}" in ${file}`, async () => {
    expect(await isRefused(file, specifier)).toBe(true);
  });
}

const ALLOWED: [string, string, string][] = [
  ["the shared jobs in their module", JOBS, "@jobdash/db/schema/jobs"],
  ["the shared jobs in ingest", INGEST, "@jobdash/db/schema/jobs"],
  ["the skills in the cv module", CV, "@jobdash/db/schema/skills"],
  ["the skills in ingest", INGEST, "@jobdash/db/schema/skills"],
  ["the skills in the jobs module", JOBS, "@jobdash/db/schema/skills"],
  ["the search index in the jobs module", JOBS, "@jobdash/db/schema/job-fts"],
  ["the sources in the jobs module", JOBS, "@jobdash/db/schema/ingest"],
  ["the runs in the sources module", SOURCES, "@jobdash/db/schema/ingest"],
  ["the shared jobs in the sources module", SOURCES, "@jobdash/db/schema/jobs"],
  ["the insights in ingest", INGEST, "@jobdash/db/schema/insights"],
  ["the invites in their module", INVITES, "@jobdash/db/schema/invites"],
  ["the accounts in the users module", USERS, "@jobdash/db/schema/auth"],
  ["core in an app", ROUTE, "@jobdash/core"],
  ["core's schemas in an app", WORKFLOW, "@jobdash/core/schemas"],
  ["the database client factory in an app", ROUTE, "@jobdash/db/client"],
  ["the database tables in core", CORE, "@jobdash/db/schema/ingest"],
  ["Drizzle in core", CORE, "drizzle-orm"],
  ["Drizzle in db", DB, "drizzle-orm/d1"],
  ["core's schemas in a component", COMPONENT, "@jobdash/core/schemas"],
  ["the market-fit figure in a component", COMPONENT, "@jobdash/core/fit"],
  ["what a CV still lacks, in a component", COMPONENT, "@jobdash/core/completeness"],
  ["the years that a skill's jobs come to, in a component", COMPONENT, "@jobdash/core/years"],
  ["a module's own user data", CV, "@jobdash/db/schema/cv"],
  ["any table in the factories", "packages/core/src/testing/factories.ts", "@jobdash/db/schema/cv"],
  [
    "the root's test set-up in a journey",
    "apps/web/e2e/jobs.spec.ts",
    "../../../testing/no-internet",
  ],
  [
    "test helpers in the test-only route",
    "apps/web/src/app/api/test/sign-in/route.e2e.ts",
    "@jobdash/core/testing",
  ],
  ["test helpers in a test", "apps/web/src/server/jobs.test.ts", "@jobdash/core/testing"],
  [
    "test helpers in a component test",
    "apps/web/src/features/jobs/row.test.tsx",
    "@jobdash/core/testing",
  ],
  ["test helpers in a journey", "apps/web/e2e/jobs.spec.ts", "@jobdash/core/testing"],
  ["a module named like an app, inside the same workspace", CORE, "../ingest/schemas"],
];
for (const [what, file, specifier] of ALLOWED) {
  test(`allows ${what}: "${specifier}" in ${file}`, async () => {
    expect(await isRefused(file, specifier)).toBe(false);
  });
}

const OTHER_FORMS: [string, string, string, boolean][] = [
  [
    "Drizzle's shortcut to every table",
    JOBS,
    `export const load = (db) => db.query.cv.findMany();`,
    true,
  ],
  [
    "Drizzle's shortcut through deps",
    JOBS,
    `export const load = (deps) => deps.db.query.cv.findMany();`,
    true,
  ],
  ["Drizzle's shortcut, destructured", JOBS, `export const { query } = deps.db;`, true],
  [
    "Drizzle's shortcut, destructured in the parameters",
    JOBS,
    `export const load = ({ db: { query } }) => query.cv.findMany();`,
    true,
  ],
  ["a search text named query", JOBS, `export const search = ({ query }) => query.trim();`, false],
  ["a template as the name", ROUTE, "export const load = () => import(`drizzle-orm`);", true],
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
    expect(await isCodeRefused(file, code)).toBe(refused);
  });
}
