Type: research
Status: resolved
Assignee: claude (research subagent, 2026-12-23)
Blocked by:
Map: ../map.md

# Research: testing Next.js, D1 and Workflows on Cloudflare

## Question

Findings: [research/20-testing-on-cloudflare.md](../research/20-testing-on-cloudflare.md)

The stack is fixed: Next.js 16 on OpenNext for Cloudflare (ADR 0002), D1 + Drizzle (ADR 0003), an ingest Worker with Cron → Workflow (ADR 0004), Better Auth (ADR 0006), the Vercel AI SDK through AI Gateway (ADR 0007), Vitest + Playwright, and CI in GitHub Actions against Access-gated previews (ADRs 0010, 0011). What do current primary sources say about testing each part?

Look at:
- **`@cloudflare/vitest-pool-workers`**: the current version and which Vitest versions it supports; D1 in tests (applying migrations, per-test isolated storage, FTS5 availability); testing Workflows (introspection/mocking APIs) and `scheduled` handlers; mocking outbound `fetch`; coverage support on workerd.
- **Next.js on OpenNext**: can Server Functions, route handlers and server components be tested under the workers pool, or only in Node? What do `opennextjs-cloudflare preview` and `wrangler dev` offer for local end-to-end runs?
- **D1 fidelity trade-off**: Miniflare D1 vs better-sqlite3 / libSQL in Node for fast tests (FTS5, the 100-bound-parameter limit, `db.batch()` semantics).
- **Better Auth**: test helpers, creating sessions programmatically, Playwright `storageState` patterns.
- **Playwright behind Cloudflare Access**: service-token headers, and running against `wrangler versions upload` preview URLs.
- **AI SDK**: the current mock-model API and testing structured output with validate-and-retry.
- **React component tests**: Vitest browser mode vs jsdom/happy-dom with React 19 and Testing Library; axe accessibility checks.

For each: what works today, version constraints, known gaps, and links. Output: findings in `research/20-testing-on-cloudflare.md`. It blocks [Decide the testing strategy](21-testing-strategy.md).

## Answer

- **`@cloudflare/vitest-pool-workers` is deprecated** (0.23.0, Vitest 4 only). Use **`@cloudflare/vitest-plugin` 1.13.2** (`cloudflareTest()` Vite plugin), which supports Vitest 4.1+ and 5 (latest 5.1.2). Coverage is **Istanbul only**. Open gaps on Vitest 5.1.1+: wrong source positions, so inline snapshots can be written into the wrong test (#17153, fix PR #17568 open), and CJS deps loaded as ESM (#16252).
- **D1:** `readD1Migrations` + `applyD1Migrations` in a setup file. Storage is isolated **per test file, not per test** (`isolatedStorage` was removed; use cleanup or `reset()`). FTS5 is supported.
- **Workflows and cron:** `introspectWorkflow` / `introspectWorkflowInstance` with `disableSleeps`, `mockStepResult`, `mockStepError`, `waitForStatus` and more. `createScheduledController()` for `scheduled`. Outbound `fetch` is mocked with MSW 3 + `@msw/cloudflare`.
- **New Cloudflare test server** (`createTestHarness()` in Wrangler, experimental `@cloudflare/test-server`) runs the production build for integration and Playwright tests, with `scheduled()`, Workflow introspection and D1 migrations. Whether it runs OpenNext's build is **unverified** (spike).
- **Next.js:** no documented way to run Server Functions, route handlers or RSC under the Vitest plugin. Next.js says async Server Components need E2E. Keep Next.js files thin, test domain modules in workerd, and run Playwright against `opennextjs-cloudflare preview` (= `wrangler dev` on the build).
- **D1 fidelity (measured):** local Miniflare D1 enforces the 100-parameter limit, has FTS5, rolls back failed `batch()` as a whole, and applies the production authorizer. better-sqlite3 accepts 101 parameters, and Drizzle's better-sqlite3 driver has no `batch()`. **Test against Miniflare D1 only.**
- **Better Auth 1.7** has a `testUtils()` plugin (`createUser`/`saveUser`, `login`, `getAuthHeaders`, `getCookies` for Playwright, OTP capture). Keep it in a test-only auth instance. For a deployed preview, use a Playwright setup project logging in with seeded accounts, saving `storageState` per role.
- **Access:** a service token with a **Service Auth** policy; send `CF-Access-Client-Id` and `CF-Access-Client-Secret` (via `extraHTTPHeaders`, scoped to the preview origin). The Worker-level Access UI lacks service tokens, so edit the app in Zero Trust.
- **Planning drift:** Cloudflare now says **not** to use Version URLs (`wrangler versions upload`) for PR testing and recommends **Worker Previews** (`wrangler preview`, per-branch bindings). Preview Workflow bindings and crons hit production. ADR 0010/0011 need revisiting, and OpenNext + `wrangler preview` is unverified.
- **AI SDK v7:** `MockLanguageModelV4` from `ai/test`; `doGenerate` takes an array (one response per call) and `doGenerateCalls` records calls, enough to test bad-JSON → `NoObjectGeneratedError` → one retry. **React:** jsdom + RTL 16.3 (React 19) or Vitest browser mode + `vitest-browser-react`. Vitest 5 + jsdom 31 need Node 24.15+. Use `@axe-core/playwright` for accessibility; `vitest-axe` is unmaintained.
