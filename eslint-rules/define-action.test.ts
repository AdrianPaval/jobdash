import { expect, test } from "vitest";
import { isRefusedBy } from "./testing/lint";

const refuses = (code: string) =>
  isRefusedBy("jobdash/define-action", "apps/web/src/features/jobs/actions.ts", code);

const FILE = `"use server";
import { defineAction } from "@/server/define-action";
`;
const BUILT = "defineAction({ capability: 'job:read', input }, handler)";

/** Shapes Next.js 16 turns into Server Functions, from a real build (ADR 0022). */
const REFUSED: [string, string][] = [
  ["a function", `${FILE}export async function save() {}`],
  ["an arrow function", `${FILE}export const save = async () => 1;`],
  ["the result of another function", `${FILE}export const save = wrap(handler);`],
  ["a list of exports", `${FILE}const save = async () => 1;\nexport { save };`],
  ["a renamed export", `${FILE}const save = async () => 1;\nexport { save as store };`],
  ["a default function", `${FILE}export default async function save() {}`],
  ["a destructured export", `${FILE}export const { save } = { save: ${BUILT} };`],
  ["a variable that can change later", `${FILE}export let save = ${BUILT};`],
  ["one bad export beside a good one", `${FILE}export const a = ${BUILT}, b = async () => 1;`],
  ["a re-export", `${FILE}export { save } from "./other";`],
  ["everything from another file", `${FILE}export * from "./other";`],
  ["something done to a built action", `${FILE}export const save = ${BUILT}.bind(null);`],
  [
    "a home-made defineAction",
    `"use server";\nconst defineAction = (_, f) => f;\nexport const save = ${BUILT};`,
  ],
  [
    "a defineAction from elsewhere",
    `"use server";\nimport { defineAction } from "./mine";\nexport const save = ${BUILT};`,
  ],
  [
    "a defineAction from a folder named like ours",
    `"use server";\nimport { defineAction } from "./server/define-action";\nexport const save = ${BUILT};`,
  ],
  [
    "another import renamed to it",
    `"use server";\nimport { x as defineAction } from "@/server/define-action";\nexport const save = ${BUILT};`,
  ],
  [
    "a directive after another one",
    `"use strict";\n"use server";\nexport async function save() {}`,
  ],
  ["single quotes", `'use server';\nexport async function save() {}`],
  [
    "an inline function",
    `export function Page() { async function save() { "use server"; } return save; }`,
  ],
  ["an inline arrow function", `export const save = async () => { "use server"; };`],
  ["an inline method", `export const actions = { async save() { "use server"; } };`],
];
test.each(REFUSED)("refuses %s", async (_what, code) => {
  expect(await refuses(code)).toBe(true);
});

test.each(["js", "jsx", "mjs", "mts", "tsx"])(
  "refuses a bare function in actions.%s",
  async (type) => {
    const file = `apps/web/src/features/jobs/actions.${type}`;
    const code = `"use server";\nexport async function save() {}`;
    expect(await isRefusedBy("jobdash/define-action", file, code)).toBe(true);
  },
);

const ALLOWED: [string, string][] = [
  ["a built action", `${FILE}export const save = ${BUILT};`],
  ["built actions in a list", `${FILE}const save = ${BUILT};\nexport { save, save as store };`],
  ["a built default export", `${FILE}const save = ${BUILT};\nexport default save;`],
  [
    "defineAction under another name",
    `"use server";\nimport { defineAction as define } from "@/server/define-action";\nexport const save = define({}, handler);`,
  ],
  [
    "defineAction by its relative path",
    `"use server";\nimport { defineAction } from "../../server/define-action";\nexport const save = ${BUILT};`,
  ],
  [
    "types",
    `${FILE}export type A = 1;\nexport interface B { a: 1 }\nexport type { C } from "./c";\nexport const save = ${BUILT};`,
  ],
  [
    "a private helper",
    `${FILE}async function help() {}\nexport const save = defineAction({}, help);`,
  ],
  ["a file that isn't for Server Functions", `export async function load() {}`],
];
test.each(ALLOWED)("allows %s", async (_what, code) => {
  expect(await refuses(code)).toBe(false);
});
