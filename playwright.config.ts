import { defineConfig } from "@playwright/test";
import { NO_INTERNET_ARGS } from "./testing/no-internet-browser.ts";

const isCI = !!process.env.CI;

/** The journeys, against the app built with `pnpm e2e:build` (ADR 0024). */
export default defineConfig({
  testDir: "apps/web/e2e/journeys",
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  workers: 2,
  reporter: isCI ? [["list"], ["./testing/summary-reporter.ts"]] : [["list"]],
  use: {
    trace: "on-first-retry",
    serviceWorkers: "block",
    launchOptions: { args: NO_INTERNET_ARGS },
  },
  projects: [
    { name: "en", use: { locale: "en-GB" } },
    { name: "it", use: { locale: "it-IT" } },
  ],
});
