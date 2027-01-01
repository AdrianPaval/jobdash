import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { readYoga, VENDOR } from "./yoga.ts";

test("the converted Yoga is the one that the PDF library asks for", () => {
  const { version, hash } = readYoga();
  const source: unknown = JSON.parse(readFileSync(join(VENDOR, "source.json"), "utf8"));
  expect(source, "run `node scripts/convert-yoga.ts`").toEqual({ version, hash });
});
