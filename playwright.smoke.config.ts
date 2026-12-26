import { defineConfig } from "@playwright/test";

const baseURL = process.env.SMOKE_URL;
if (!baseURL) throw new Error("Set SMOKE_URL to the address to check");

/** A few read-only checks against a deployed Preview: `SMOKE_URL=… pnpm e2e:smoke`. */
export default defineConfig({
  testDir: "apps/web/e2e/smoke",
  retries: 1,
  workers: 1,
  reporter: "list",
  use: { baseURL, trace: "off" }, // a trace would hold the Access token
});
