import { expect, test } from "vitest";
import { isRefusedBy } from "./testing/lint";

const refuses = (file: string, matcher: string) =>
  isRefusedBy("no-restricted-syntax", file, `test("x", () => { expect(1).${matcher}("1"); });`);

// Vitest 5 can write them into the wrong test inside workerd (workers-sdk #17153).
test.each(["toMatchInlineSnapshot", "toThrowErrorMatchingInlineSnapshot"])(
  "refuses %s in the workerd tier only",
  async (matcher) => {
    expect(await refuses("packages/core/src/cv/cv.test.ts", matcher)).toBe(true);
    expect(await refuses("packages/db/src/chunk.test.ts", matcher)).toBe(true);
    expect(await refuses("apps/ingest/src/workflow.test.ts", matcher)).toBe(true);
    expect(await refuses("apps/web/src/server/get-actor.test.ts", matcher)).toBe(false);
  },
);
