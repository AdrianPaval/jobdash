/** Fails when English and Italian don't have the same messages: `pnpm i18n:check`. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

type Messages = { [key: string]: string | Messages };
const messagesSchema: z.ZodType<Messages> = z.lazy(() =>
  z.record(z.string(), z.union([z.string(), messagesSchema])),
);

const folder = process.argv[2] ?? "apps/web/messages";

/** Every text by its full key, such as `errors.not_found`. */
function flatten(messages: Messages, prefix = ""): [string, string][] {
  return Object.entries(messages).flatMap(([key, value]) =>
    typeof value === "string" ? [[prefix + key, value]] : flatten(value, `${prefix}${key}.`),
  );
}
const read = (file: string) =>
  new Map(flatten(messagesSchema.parse(JSON.parse(readFileSync(join(folder, file), "utf8")))));

const languages = { "en.json": read("en.json"), "it.json": read("it.json") };
const keys = new Set(Object.values(languages).flatMap((texts) => [...texts.keys()]));
const problems = Object.entries(languages).flatMap(([file, texts]) =>
  [...keys].flatMap((key) => {
    const text = texts.get(key);
    if (text === undefined) return [`${file}: ${key} is missing`];
    return text.trim() ? [] : [`${file}: ${key} is empty`];
  }),
);

if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exitCode = 1;
} else console.log(`${keys.size} messages in both languages`);
