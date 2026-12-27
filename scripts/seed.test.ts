import { expect, test } from "vitest";
import { runScript } from "./testing/run-script";

test.each([["--env", "production"], ["--env", "prod"], []])(
  "never seeds production (%s %s)",
  async (...args) => {
    const { code, output } = await runScript("seed.ts", args);
    expect(code).toBe(1);
    expect(output).toContain("Usage: pnpm db:seed --env <local|preview>");
  },
);
