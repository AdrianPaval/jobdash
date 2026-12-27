import { setupNetwork } from "@msw/cloudflare";
import { env } from "cloudflare:workers";
import { afterAll, afterEach, beforeAll } from "vitest";
import { createHttp } from "../http";

/** Answers `fetch` with the test's own handlers. Anything else fails: see `outboundService`. */
export const network = setupNetwork();
beforeAll(() => {
  network.enable();
});
afterEach(() => {
  network.resetHandlers();
});
afterAll(() => {
  network.disable();
});

/** An `http` with a budget that never ends, for tests about something else. */
export const testHttp = (options: Partial<Parameters<typeof createHttp>[0]> = {}) =>
  createHttp({
    clock: { now: () => Date.parse("2026-06-15T10:00:00Z") },
    appUrl: "https://app.example",
    files: env.FILES,
    rawKey: "raw/test/1/1.json.gz",
    takeRequest: () => Promise.resolve(true),
    send: fetch,
    ...options,
  });
