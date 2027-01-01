import { resolve } from "node:path";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";
import { NO_INTERNET_ARGS } from "./testing/no-internet-browser.ts";

const fromRoot = (path: string) => resolve(import.meta.dirname, path);

/** The three Vitest tiers of ADR 0024. A test's place and suffix decide where it runs. */
export default defineConfig({
  test: {
    coverage: {
      provider: "istanbul",
      include: ["apps/*/src/**/*.{ts,tsx}", "packages/*/src/**/*.ts"],
      reporter: ["text-summary", "json-summary"],
    },
    projects: [
      {
        resolve: {
          alias: { "sanitize-html": fromRoot("packages/core/node_modules/sanitize-html") },
        },
        plugins: [
          cloudflareTest({
            main: fromRoot("apps/ingest/src/worker.ts"),
            miniflare: {
              compatibilityDate: "2026-12-17",
              compatibilityFlags: ["nodejs_compat"],
              d1Databases: ["DB"],
              r2Buckets: ["FILES"],
              workflows: { INGEST: { name: "ingest", className: "IngestWorkflow" } },
              bindings: {
                // The live path of the ingest Worker. Its requests still go to the test's handlers.
                APP_ENV: "production",
                APP_URL: "https://app.example",
                TEST_MIGRATIONS: await readD1Migrations(fromRoot("packages/db/migrations")),
              },
              outboundService: ({ url }: { url: string }) => {
                throw new Error(`A test tried to reach the internet: ${url}`);
              },
            },
          }),
        ],
        test: {
          name: "workerd",
          include: ["{packages/*,apps/ingest}/src/**/*.test.ts"],
          setupFiles: ["testing/apply-migrations.ts"],
          // Whole ingest runs and hundreds of jobs in one test, while the other files run beside it.
          testTimeout: 30_000,
          // CommonJS, which the pool can't load by itself (ADR 0024).
          deps: { optimizer: { ssr: { enabled: true, include: ["sanitize-html"] } } },
        },
      },
      {
        // Found up front: a package that Vite finds during a run is reloaded with a second React.
        // `react-dom` is found from the app only, so the scan misses it.
        optimizeDeps: {
          entries: ["apps/web/src/{features,ui}/**/*.{ts,tsx}"],
          include: ["vitest-browser-react > react-dom"],
        },
        resolve: {
          alias: {
            "@": fromRoot("apps/web/src"),
            "yoga-layout/load": fromRoot("apps/web/vendor/yoga/load.js"), // as in next.config.ts
          },
          dedupe: ["react", "react-dom"],
        },
        test: {
          name: "component",
          include: ["apps/web/src/{features,ui}/**/*.test.tsx"],
          setupFiles: ["testing/next-in-browser.ts"],
          browser: {
            enabled: true,
            headless: true,
            screenshotFailures: false,
            provider: playwright({ launchOptions: { args: NO_INTERNET_ARGS } }),
            instances: [{ browser: "chromium" }],
          },
        },
      },
      {
        resolve: {
          alias: {
            "@": fromRoot("apps/web/src"),
            "server-only": fromRoot("testing/server-only.ts"),
          },
        },
        test: {
          name: "node",
          include: ["apps/web/src/server/**/*.test.ts", "{scripts,eslint-rules}/*.test.ts"],
          setupFiles: ["testing/no-internet.ts"],
          // Real password hashing, and scripts that start Wrangler several times.
          testTimeout: 120_000,
          hookTimeout: 60_000,
        },
      },
    ],
  },
});
