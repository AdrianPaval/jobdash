import { existsSync, readdirSync } from "node:fs";
import { expect, test } from "vitest";
import "./bundler-imports.ts";

const { SOURCES_ON_PERMISSION } = await import("../packages/core/src/index.ts");

const FOLDER = "docs/source-permissions";

test("a source is allowed only with its record, and every record is in use", () => {
  const named = SOURCES_ON_PERMISSION.flatMap(({ record }) => record ?? []);
  for (const record of named) expect(existsSync(record), record).toBe(true);
  const kept = readdirSync(FOLDER).filter((file) => file !== "README.md");
  expect(kept.map((file) => `${FOLDER}/${file}`).sort()).toEqual([...named].sort());
});
