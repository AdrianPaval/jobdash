import { ESLint } from "eslint";
import { expect } from "vitest";

const eslint = new ESLint();

/** Lints code with the repo's own config, as if it stood in the given file. */
export async function isRefusedBy(rule: string, file: string, code: string) {
  const [result] = await eslint.lintText(code, { filePath: file });
  expect(
    result?.messages.filter(({ fatal }) => fatal),
    "the file must parse",
  ).toEqual([]);
  return result?.messages.some(({ ruleId }) => ruleId === rule) ?? false;
}
