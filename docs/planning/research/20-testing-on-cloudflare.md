# Research: testing Next.js, D1 and Workflows on Cloudflare

Researched 2026-12-23 against Cloudflare's docs, the npm registry, the GitHub repos of `cloudflare/workers-sdk` and `opennextjs/opennextjs-cloudflare`, and the docs for Next.js, Vitest, Playwright, Better Auth, the AI SDK and Drizzle. Versions come from the npm registry on that date [S1]. Every claim cites a source in the Sources list at the end, e.g. [S2]. **PROBE** marks a result I measured myself in a throwaway local script (wrangler 4.177.0 `getPlatformProxy()` and better-sqlite3 13.2.0, see [S30]). **UNVERIFIED** marks a claim no primary source confirms; the reason is given.

It answers [issue 20](../issues/20-research-testing-on-cloudflare.md) and feeds [Decide the testing strategy](../issues/21-testing-strategy.md).

## Summary

- **The package has been renamed.** `@cloudflare/vitest-pool-workers` is deprecated (last release 0.23.0, 2026-10-07, and it only supports Vitest `^4.1.0`). The replacement is **`@cloudflare/vitest-plugin` 1.13.2**, which supports **Vitest 4.1+ and 5**. Vitest 5 needs plugin 1.4.0 or later. Config is a Vite plugin, `cloudflareTest()`, not a custom pool [S1][S2][S3][S4].
- **Cloudflare now splits testing into two tools.** Use the Vitest plugin for unit tests that run inside workerd with real bindings. Use the new **test server** for integration tests: `createTestHarness()` in Wrangler, or `@cloudflare/test-server` 0.3.2 for the new `cf` CLI. The test server is **experimental**, and it runs the production build from any Node test runner, Playwright included [S5][S6].
- **D1, Workflows and cron can all be tested today.**
  - **D1:** `readD1Migrations()` + `applyD1Migrations()` in a setup file. Storage is isolated **per test file, not per test**, and `reset()` clears everything [S7][S8][S9].
  - **Workflows:** introspection API with `disableSleeps`, `mockStepResult`, `mockStepError`, `waitForStatus` and more [S7][S10].
  - **Cron:** `createScheduledController()` in unit tests, `worker.scheduled()` in the test server, `/cdn-cgi/local/scheduled` in `wrangler dev` [S7][S10][S11].
  - **Outbound `fetch`:** mocked with **MSW 3 + `@msw/cloudflare`** [S12].
  - **Coverage:** **Istanbul only**; V8 coverage is not supported on workerd [S13].
- **Next.js server code can't run under the Vitest plugin, and nothing documents a way to do it.**
  - Next.js says Vitest does not support `async` Server Components and recommends E2E tests for them [S14][S15].
  - Neither OpenNext nor Cloudflare documents unit-testing Server Functions or route handlers in workerd. OpenNext's own tests still use hand-written Cloudflare mocks (open issue #1209) [S16][S17].
  - The practical split: business logic lives in plain modules tested in workerd; Next.js files are thin; full pages are covered by Playwright against `opennextjs-cloudflare preview`, which is `wrangler dev` on the built Worker [S18][S19].
- **Local D1 behaves like production; better-sqlite3 does not (PROBE).** Local D1 (Miniflare, via Wrangler):
  - rejects 101 bound parameters (`too many SQL variables`);
  - supports FTS5;
  - rolls back a whole `batch()` when one statement fails;
  - blocks `sqlite_version()` through the same authorizer production uses.

  better-sqlite3 accepts 101 parameters and has FTS5, but Drizzle's `better-sqlite3` driver has **no `db.batch()`**; only the D1 and libSQL drivers do [S20][S21][S22][S30]. **So test against Miniflare D1, not a Node SQLite stand-in.**
- **Better Auth 1.7.x ships a `testUtils()` plugin.** It can create and save users, create sessions with `login()`, `getAuthHeaders()` and `getCookies()` (Playwright-ready cookie objects), and capture OTPs. The docs say to keep it in a separate test-only auth instance [S23].
- **Playwright behind Access works with a service token.** Send `CF-Access-Client-Id` and `CF-Access-Client-Secret` on every request; the policy action must be **Service Auth** [S24]. In Playwright, `extraHTTPHeaders` sends them with *every* request [S25].
- **Planning drift: Cloudflare has shipped "Worker Previews" (`wrangler preview`, Wrangler 4.135+).** It now says **not** to use Version URLs (`wrangler versions upload`) for PR testing. Previews get their own vars, secrets and bindings per branch, and can be protected with Access [S26][S27]. ADR 0010 and ADR 0011 were written against Version URLs (`opennextjs-cloudflare upload` still calls `wrangler versions upload`). Whether OpenNext works with `wrangler preview` is **UNVERIFIED** (see §5).
- **AI SDK v7 (7.1.18):** `MockLanguageModelV4` from `ai/test`. `doGenerate` accepts an **array**, one response per call, and `model.doGenerateCalls` records the calls. That is exactly what a "bad JSON → retry once → good JSON" test needs. A schema failure throws `NoObjectGeneratedError` [S28][S29].
- **React component tests:**
  - **jsdom** (Next.js's documented setup) works for synchronous components.
  - **Vitest browser mode** with `@vitest/browser-playwright` + `vitest-browser-react` 2.3.0 supports React 19 and Vitest 5. Its docs do not label it experimental.
  - Vitest 5 + jsdom 31 need **Node 24.15+**, or ^22.22.2.
  - For accessibility, use `@axe-core/playwright` 4.14.1 in E2E. The `vitest-axe` matcher hasn't been released since 2022 [S1][S14][S31][S32][S33].

## Versions on 2026-12-23

| Package | Latest | Constraint that matters |
|---|---|---|
| `@cloudflare/vitest-plugin` | 1.13.2 (2026-12-21) | peer `vitest ^4.1.0 \|\| ^5.0.0`; Vitest 5 needs ≥1.4.0 [S1][S3] |
| `@cloudflare/vitest-pool-workers` | 0.23.0 (2026-10-07), **deprecated** | peer `vitest ^4.1.0`; "will not receive future updates" [S1][S2] |
| `@cloudflare/test-server` | 0.3.2 (2026-12-21) | experimental; for the `cf` CLI. Wrangler projects use `createTestHarness()` [S1][S6] |
| `vitest` | 5.1.2 (4.1.12 is the last 4.x) | Node `^22.12 \|\| ^24 \|\| >=26` [S1] |
| `wrangler` | 4.177.0 | Node ≥22.19; Previews need ≥4.135.0 [S1][S26] |
| `@opennextjs/cloudflare` | 1.21.2 | peer `next >=15.5.31 <16 \|\| >=16.5.2`, `wrangler ^4.160.1` [S1][S34] |
| `next` | 16.5.3 | 16.5.2 is the floor after the 2026-12-15 security release [S34] |
| `react` | 19.3.1 | — |
| `@playwright/test` | 1.66.1 | Node ≥20 |
| `better-auth` | 1.7.31 | peer `vitest ^2–^5`, `drizzle-orm ^0.45.2 \|\| >=1.0.0-rc.1` [S1] |
| `ai` | 7.1.18 | `MockLanguageModelV4` in `ai/test` [S28] |
| `drizzle-orm` / `drizzle-kit` | 0.45.4 / 0.31.11 (1.0.0-rc.6 on `rc`) | — |
| `msw` / `@msw/cloudflare` | 3.0.13 / 0.2.0 | `@msw/cloudflare` peer `msw >=3` [S1][S12] |
| `jsdom` / `happy-dom` | 31.3.0 / 21.0.4 | jsdom 31: Node `^22.22.2 \|\| ^24.15.0 \|\| >=26` [S1] |
| `@testing-library/react` | 16.3.3 | peer React 18/19 |
| `vitest-browser-react` | 2.3.0 | peer React 18/19, Vitest 4/5 |
| `@vitest/browser-playwright` | 5.1.2 | — |
| `axe-core` / `@axe-core/playwright` | 4.14.1 / 4.14.1 | — |
| `vitest-axe` | 0.1.0 (2022-10-21) | unmaintained |
| `better-sqlite3` | 13.2.0 (SQLite 3.54.1, FTS5 compiled in) | [S21] |

## 1. Workers Vitest integration (`@cloudflare/vitest-plugin`)

### What works today
- **Setup:** `npm i -D vitest @cloudflare/vitest-plugin`. In `vitest.config.ts`, add `cloudflareTest({ wrangler: { configPath: "./wrangler.jsonc" } })` to `plugins`; the fixtures use the shorthand `config: true`. Bindings come from the Wrangler config. Test-only bindings go under `miniflare: {...}`. `remoteBindings: false` keeps tests offline [S3][S4][S8].
- **Migrating from the old package:** helpers move from `@cloudflare/vitest-pool-workers/config` to the package root, and there is no `/config` subpath. Codemod: `npx @cloudflare/codemods vitest:pool-workers-to-vitest-plugin`. It does not fix `/config` imports [S2].
- **Test APIs** (`cloudflare:test` and `cloudflare:workers`) [S7]:
  - `env` and `exports` from `cloudflare:workers`. `exports` replaces `SELF` and does not expose Assets.
  - `createExecutionContext()` / `waitOnExecutionContext()`.
  - `createScheduledController()` for `scheduled` handlers.
  - `createMessageBatch()`, Durable Object helpers, and `reset()`, which clears local KV, R2, D1, Cache and DO storage, including migration history.

### D1 in tests
- **Migrations:** call `readD1Migrations(dir)` in the Node-side config and pass the result in as a test-only binding (`miniflare.bindings.TEST_MIGRATIONS`). Then call `applyD1Migrations(env.DB, env.TEST_MIGRATIONS)` in a `setupFiles` entry. It only applies migrations that haven't run yet, so it is safe to run more than once [S8]. Point `readD1Migrations` at Drizzle's output folder, the same `migrations_dir` ADR 0003 sets.

  ```ts
  // vitest.config.ts (illustrative)
  const migrations = await readD1Migrations(path.join(import.meta.dirname, "../db/drizzle"));
  export default defineConfig({
    plugins: [cloudflareTest({ config: true, miniflare: { bindings: { TEST_MIGRATIONS: migrations } } })],
    test: { setupFiles: ["./test/apply-migrations.ts"] },
  });
  ```
- **Isolation:** each test **file** gets its own storage. Tests in the same file **share** it. The old `isolatedStorage` (per-test rollback) and `singleWorker` options are gone and ignored. Cloudflare's suggestions: delete only the rows you created in `afterEach`, use unique IDs per test, `reset()` between *sequential* tests, or split into separate files. Never call `reset()` between concurrent tests [S9].
- **FTS5:** supported in D1, including `fts5vocab` [S20]. **PROBE:** a local D1 `CREATE VIRTUAL TABLE … USING fts5` and `MATCH` query worked [S30].
- **Fake timers** don't change SQLite `CURRENT_TIMESTAMP`. Bind `Date.now()` as a parameter instead [S13].

### Workflows
- **Unit level** (plugin ≥1.0.0) [S7][S10]:
  - **Entry points:** `introspectWorkflow(env.WF)` controls all new instances. `introspectWorkflowInstance(env.WF, id)` controls one known instance.
  - **Modifiers:** `disableSleeps`, `disableRetryDelays`, `mockStepResult`, `mockStepError(step, err, times?)`, `forceStepTimeout`, `mockEvent`, `forceEventTimeout`.
  - **Assertions:** `waitForStepResult`, `waitForStatus`, `getOutput`, `getError`.
  - **Cleanup:** dispose introspectors with `await using`.
  - **Binding must come from `env`:** introspection throws on a Workflow taken from `ctx.exports`.

  ```ts
  await using wf = await introspectWorkflow(env.INGEST_WORKFLOW);
  await wf.modifyAll(async (m) => {
    await m.disableSleeps();
    await m.mockStepError({ name: "fetch:remotive" }, new Error("503"), 1); // first attempt fails
  });
  await worker.scheduled(createScheduledController({ cron: "0 4 * * *" }), env, ctx);
  const [instance] = await wf.get();
  await instance.waitForStatus("complete");
  ```
- **Integration level** (test server): `worker.introspectWorkflow("BINDING")` and `worker.scheduled({ cron, scheduledTime })` run against the real build. `server.getLogs()` lets a test assert on log lines [S10].
- **Local dev:** Workflows run locally in `wrangler dev`. They are not supported as remote bindings or with `wrangler dev --remote` [S35]. Fire the cron with `curl "http://localhost:8787/cdn-cgi/local/scheduled?cron=…&time=…"`; add `?format=json` for a structured result [S11].
- **Gap:** I found no dedicated Workflows known-issues list. The "Test Workflows" page in the Workflows docs just points to the test-APIs section [S36].

### Mocking outbound `fetch`
- Use **MSW 3 + `@msw/cloudflare`**: `setupNetwork()` once, `enable` / `resetHandlers` / `disable` in a setup file, and `network.use(http.get(...))` per test [S12]. The migration guide points here instead of the old approach [S2]. This fits ADR 0010's recorded fixture responses: load each fixture into an MSW handler.
- In test-server and Playwright tests, use plain `msw/node` `setupServer()` with `onUnhandledRequest: "error"` [S37].

### Coverage
- "Native V8 coverage is not supported. You must use instrumented code coverage via Istanbul instead" [S13]. So use `@vitest/coverage-istanbul` for the workerd project.

### Known gaps (open as of 2026-12-23)
- **Wrong source positions with Vitest 5.1.1+.** A failing `toMatchInlineSnapshot()` is reported at the wrong line, and `vitest -u` can write the new value into a *later* test's snapshot. Issue #17153 is open; fix PR #17568 is open [S38][S39]. Until it lands, **avoid inline snapshots** in workerd tests, or pin Vitest 5.0.x / 4.1.x.
- **Vitest 5 loads a `"type": "commonjs"` dependency as ESM in inline projects.** The reported example is `ipaddr.js`, which passes on Vitest 4.1.11. Issue #16252 is open [S40]. Workaround from the docs: pre-bundle it with `deps.optimizer` [S13].
- **Dynamic `import()`** doesn't work inside handlers called through `exports.default.fetch()`. Use static imports [S13].
- **Several Vitest 5.0/5.1 breakages were fixed in October–November 2026:** coverage teardown, `fsModuleCache`, setup-file exits, mocked imports with `AsyncLocalStorage`. They show the plugin trails new Vitest minors by a few weeks [S41].

## 2. Next.js on OpenNext

### Inside the Vitest plugin (workerd)? No documented path.
- Next.js: *"Since `async` Server Components are new to the React ecosystem, Vitest currently does not support them … we recommend using **E2E tests** for `async` components."* The Vitest guide uses `environment: 'jsdom'` and React Testing Library. It also says jsdom does not run the App Router navigation runtime [S14][S15].
- OpenNext's docs have no testing guide beyond "run the preview" [S18]. Its own repo still uses hand-written Cloudflare mocks; open issue #1209 asks to move to the Workers Vitest integration [S17]. Searches of both repos found no guide or issue about running Server Functions, route handlers or RSC under the Vitest plugin [S16].
- **Inference (UNVERIFIED):** a Server Function can be unit-tested in **Node** as a plain async function, with `vi.mock("@opennextjs/cloudflare")` returning a fake `getCloudflareContext()`. That doesn't exercise workerd or real bindings, so it only makes sense if Server Functions are thin wrappers around domain modules. The domain modules are what run under the Vitest plugin against real D1.

### Local end-to-end runs
- **`next dev` + `initOpenNextCloudflareForDev()`** gives local bindings through `getCloudflareContext()` while running Node. OpenNext calls it "the best development workflow" [S18][S19].
- **`opennextjs-cloudflare preview`** builds, fills the cache, then **runs `wrangler dev`** on the built Worker in workerd. Extra arguments are passed through to Wrangler, and `--remote` uses production resources [S19][S42]. This is the closest local match to production and the right target for local Playwright runs.
- **Test server against the OpenNext build: UNVERIFIED.** `createTestHarness()` runs the Worker from a Wrangler config, so after `opennextjs-cloudflare build` it *should* be able to run the web Worker and the ingest Worker together, with D1 migrations and seeding (`worker.applyD1Migrations()`, `worker.getEnv()`) [S6][S43]. No source confirms it works with OpenNext's `.open-next/worker.js` and assets. Worth a Phase 0 spike, because it would give hermetic Playwright runs in CI without a deployed preview.

## 3. D1 fidelity: Miniflare vs better-sqlite3 / libSQL

| Behaviour | Production D1 | Local D1 (Miniflare / workerd) | better-sqlite3 13.2 | libSQL (`@libsql/client` 0.18) |
|---|---|---|---|---|
| Max 100 bound parameters | Yes [S22] | **Enforced**: 101 → `too many SQL variables` (PROBE) [S30] | **Not enforced**: 101 accepted (PROBE) [S30] | UNVERIFIED; it is an SQLite fork, so probably SQLite's default (32,766), not 100 |
| FTS5 (+ `fts5vocab`) | Yes [S20] | Yes (PROBE) [S30] | Yes, compiled in [S21] | UNVERIFIED |
| `batch()` atomic, in order, all-or-nothing | Yes [S44] | Yes: duplicate-key 2nd statement → 0 rows kept (PROBE) [S30] | **No `db.batch()` in Drizzle's driver** [S45] | Yes, Drizzle supports libSQL batch [S45] |
| Authorizer (blocks e.g. `sqlite_version()`) | Yes | Yes (PROBE: "not authorized to use function: sqlite_version") [S30] | No | No |
| Async API like D1 | — | Same API | Sync API; Drizzle driver differs | Async |

**Conclusion:** the chunk-to-100-parameters rule and `db.batch()` atomicity are central to ADR 0003, and only Miniflare reproduces both. A Node SQLite stand-in would hide exactly the bugs those rules exist to prevent, so it isn't worth the small speed gain. If a pure-Node project is ever needed, libSQL is the closer stand-in because it has `batch()`. It still won't enforce 100 parameters, so a lint or unit test on the chunking helper would have to cover that.

## 4. Better Auth

- **`testUtils()` plugin** (`better-auth/plugins`, on the 1.7 docs) [S23]:
  - **Factories:** `createUser()` (no database write).
  - **Database helpers:** `saveUser()`, `deleteUser()`.
  - **Auth helpers:** `login({ userId })` returns `{ session, user, headers, cookies, token }`; `getAuthHeaders({ userId })`; `getCookies({ userId, domain })` returns objects ready for Playwright's `context.addCookies()`.
  - **OTP capture:** `captureOTP: true` + `getOTP(email)`.
  - It registers **no HTTP routes**, but it adds privileged helpers on `ctx.test`. The docs recommend a separate test-only auth instance. Spreading it in conditionally can break TypeScript inference.
- **Fit with D1:** in the Vitest plugin, a test-only auth instance built over `env.DB` can seed users and get session headers for route or domain tests. **UNVERIFIED:** whether Better Auth's scrypt and Drizzle adapter run unchanged inside the Vitest plugin's workerd (`nodejs_compat` needed). ADR 0006 already lists scrypt on workerd as a Phase 0 check.
- **Playwright `storageState`:** Playwright's recommended pattern is a `setup` project that logs in once and saves `playwright/.auth/user.json`. Test projects then use `storageState` + `dependencies: ['setup']`. Delete the file when the session expires [S46].
  - **Against a deployed preview,** the Playwright process can't reach the preview D1 through `env`. The simplest options are UI login with the **seeded accounts** from ADR 0010's seed script (owner and guest), saving one storage file per role.
  - **Against a local or test-server run,** `testUtils().getCookies()` can inject sessions directly, as Better Auth's own Playwright example does [S23].

## 5. Playwright behind Cloudflare Access, and preview URLs

- **Service token:** create one, add an Access policy with action **Service Auth**, and send `CF-Access-Client-Id` and `CF-Access-Client-Secret` headers. You can also configure a single header (`read_service_tokens_from_header`). Tokens expire after a chosen duration; the CLI default is 8,760 h (one year) [S24].
- **Strict service-token mode:** if it is on, Access does not return a `CF_Authorization` cookie, so the headers must go on *every* request [S24]. In Playwright, set them in `use.extraHTTPHeaders`, which applies "with every request" [S25]. That includes third-party requests, which would leak the token. Either scope them with `page.route()` to the preview origin or make sure the app makes no third-party browser requests. (The scoping advice is my inference.)
- **The Worker-level Access UI** offers only "Cloudflare account" and "Email domain" policies. **Service tokens have to be added by editing the Access application in Zero Trust** [S47]. Worker-level Access also blocks WebSockets (403) [S47]; not an issue for this app.
- **Version URLs vs Previews (planning drift):**
  - **Version URLs** (`wrangler versions upload`) run *"against your production resources"* and are public when enabled. They have no logs in Workers Logs or `wrangler tail`, and are not generated for Workers that have Durable Objects [S48]. Cloudflare now says: *"Do not use Version URLs for branch or pull request testing. Use Previews instead."* [S27].
  - **Worker Previews** (`wrangler preview --name pr-123 --json`, Wrangler ≥4.135.0) [S26][S27][S49]:
    - Settings: each branch gets its own `previews` config block (vars, secrets, bindings), with no inheritance from production.
    - URLs and access: a stable Preview URL plus per-deploy URLs; Access protection per Worker or account-wide (`preview_worker`, `all_preview_workers`).
    - Limits: 500 Previews per Worker on Paid; a GitHub Actions example gets the URL from `--json` with `jq`.
    - Isolation: D1 and R2 are isolated only if bound to a different database or bucket.
    - **Workflow bindings use the deployed, existing Workflow.** Cron Triggers target production. Service bindings always call the *deployed* Worker [S26][S50].
  - **Consequences for ADR 0010/0011:**
    - **The web Worker:** its preview could move to `wrangler preview` with a `previews` block pointing at the `…-preview` D1 and R2. Then **ADR 0011's `wrangler versions upload` step and ADR 0010's environment setup need revisiting.**
    - **The ingest Worker:** a Preview of it would still call the *production* Workflow unless it is bound to a dedicated non-production Workflow. Keeping a separate Wrangler environment for preview ingest (ADR 0010's current shape) avoids that. Previews can also be created *under* a Wrangler environment (`wrangler preview --env preview`) [S27].
    - **UNVERIFIED:** `opennextjs-cloudflare upload` calls `wrangler versions upload` (CLI source has build, deploy, upload and preview commands, but no `wrangler preview` wrapper) [S42]. Whether `wrangler preview` can run directly on OpenNext's build output is not documented. That needs a Phase 0 spike.

## 6. AI SDK

- **Mock API (v7):** `ai/test` exports `MockLanguageModelV4`, `MockEmbeddingModelV4`, `mockId` and `mockValues`; `simulateReadableStream` comes from `ai`. Results use the v4 spec shape: `content: [{ type: 'text', text }]`, `finishReason: { unified: 'stop', raw }`, and nested `usage.inputTokens` / `usage.outputTokens` [S28]. Code written against v5 or v6 (`MockLanguageModelV2/V3`, flat `usage`) needs updating.
- **Structured output:** `generateText({ output: Output.object({ schema }) })`. Unparseable or invalid output **rejects with `NoObjectGeneratedError`**, which keeps `text`, `cause`, `usage` and `response` for logging [S29].
- **Validate-and-retry test (ADR 0007):** `doGenerate` accepts an **array**, one response per call, and `model.doGenerateCalls` records each call [S28]. A test can send invalid JSON first and valid JSON second, then assert one retry and that **both** calls were charged to the `ai_usage` ledger:

  ```ts
  const model = new MockLanguageModelV4({ doGenerate: [badJsonResult, goodJsonResult] });
  const out = await extractSkills(model, posting);   // app code: catches NoObjectGeneratedError, retries once
  expect(model.doGenerateCalls).toHaveLength(2);
  ```
- **Where it runs:** the mock is plain JS, so it works in Node and in the Vitest plugin. ADR 0007 still lists AI SDK v7 + `ai-gateway-provider` on workerd as a Phase 0 check; the mock doesn't exercise that path.

## 7. React component tests

- **jsdom path (Next.js's documented setup):** `vitest` + `@vitejs/plugin-react` + `jsdom` + `@testing-library/react` + `@testing-library/dom` (+ `vite-tsconfig-paths`). Next.js notes that Vitest 5 + jsdom 31 need **Node 24.15+** on the 24 line [S14]. jsdom 31's engines field allows `^22.22.2 || ^24.15.0 || >=26` [S1]. RTL 16.3.3 supports React 19 [S1].
- **Browser mode:** `@vitest/browser-playwright` with `instances: [{ browser: 'chromium' }]` and `vitest-browser-react` (React 18/19, Vitest 4/5). Testing Library can also be bridged in. Vitest's docs explain why a real browser is more faithful than jsdom or happy-dom, and the browser guide doesn't label it experimental [S31][S32][S33]. The cost is a Chromium download in CI, which Playwright E2E needs anyway.
- **What neither can do:** async Server Components, and App Router navigation or pending state. Those need Playwright E2E [S14].
- **Accessibility:**
  - **E2E:** `@axe-core/playwright`: `new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze()` and expect no violations. Playwright warns that automated checks catch only some issues [S51].
  - **Component level:** `axe-core` (4.14.1) can run directly in browser mode. **Inference:** call `axe.run(container)` in a browser-mode test. `vitest-axe` (0.1.0, 2022) is unmaintained, so don't depend on it [S1].

## Implications for the testing strategy (input to issue 21)

- **Use `@cloudflare/vitest-plugin`, not `vitest-pool-workers`.**
  - Pick one Vitest major for the monorepo with Vitest `projects`: a workerd project for `db`, `ingest` and domain packages; a jsdom or browser project for UI components.
  - Lean: Vitest 5.1.x with no inline snapshots in workerd tests until PR #17568 lands. Fall back to 4.1.12 if #16252 hits a dependency.
  - Use Istanbul coverage.
- **Test D1 code against Miniflare D1 only.** Apply migrations from Drizzle's folder in `setupFiles`, isolate per file, and clean up per test. Add one test per bulk writer that sends >100 rows, to prove chunking.
- **Ingest Worker:** unit-test the adapters with MSW fixtures. Test the Workflow with introspection (`mockStepError` for retry and partial-failure paths, `disableSleeps`). Test the `scheduled` handler with `createScheduledController()`.
- **Keep Next.js Server Functions and route handlers thin.** Put logic in domain modules tested in workerd, and cover pages and auth flows with Playwright.
- **E2E in two places:** locally and in CI against `opennextjs-cloudflare preview`, or the test server if the spike works; then a smaller smoke suite against the Access-gated deployed preview with service-token headers.
- **Reopen ADR 0010/0011 on preview mechanics.** Cloudflare now recommends Previews over Version URLs. Spike `wrangler preview` with OpenNext's build output, and keep the ingest Worker away from the production Workflow.
- **Phase 0 spikes:**
  1. `createTestHarness()` on the OpenNext build.
  2. `wrangler preview` on the OpenNext build.
  3. Better Auth (scrypt + Drizzle adapter) inside the Vitest plugin.
  4. `ai-gateway-provider` on workerd (already in ADR 0007).

## Sources
- [S1] npm registry metadata (dist-tags, publish times, peerDependencies, engines), fetched 2026-12-23: https://registry.npmjs.org/@cloudflare/vitest-plugin , https://registry.npmjs.org/@cloudflare/vitest-pool-workers , https://registry.npmjs.org/vitest , https://registry.npmjs.org/@opennextjs/cloudflare , https://registry.npmjs.org/better-auth , https://registry.npmjs.org/ai , https://registry.npmjs.org/jsdom , https://registry.npmjs.org/vitest-axe (and the other packages in the versions table)
- [S2] Migrate to the Vitest plugin: https://developers.cloudflare.com/workers/testing/vitest-integration/migration-guides/migrate-to-vitest-plugin/ ; deprecation notice in the `@cloudflare/vitest-pool-workers` README on npm
- [S3] Write your first test (install; "Vitest 4.1+ and Vitest 5"; Vitest 5 needs plugin 1.4.0+): https://developers.cloudflare.com/workers/testing/vitest-integration/write-your-first-test/
- [S4] Vitest integration overview: https://developers.cloudflare.com/workers/testing/vitest-integration/
- [S5] Testing overview (Vitest plugin for unit, test server for integration): https://developers.cloudflare.com/workers/testing/
- [S6] Integration test server (`@cloudflare/test-server` experimental; `createTestHarness()` for Wrangler): https://developers.cloudflare.com/workers/testing/test-server/
- [S7] Test APIs (`cloudflare:test`, Workflows introspection, `reset()`): https://developers.cloudflare.com/workers/testing/vitest-integration/test-apis/
- [S8] D1 recipe (readD1Migrations / applyD1Migrations setup): https://github.com/cloudflare/workers-sdk/tree/main/fixtures/vitest-plugin-examples/d1 ; recipes index: https://developers.cloudflare.com/workers/testing/vitest-integration/recipes/
- [S9] Isolation and concurrency: https://developers.cloudflare.com/workers/testing/vitest-integration/isolation-and-concurrency/
- [S10] Test server, interact with Workers (scheduled, Workflows, logs): https://developers.cloudflare.com/workers/testing/test-server/interact-with-workers/ ; Workflows recipe: https://github.com/cloudflare/workers-sdk/tree/main/fixtures/vitest-plugin-examples/workflows
- [S11] Cron Triggers, testing locally (`/cdn-cgi/local/scheduled`): https://developers.cloudflare.com/workers/configuration/cron-triggers/
- [S12] Mock outbound requests (MSW 3 + `@msw/cloudflare`): https://developers.cloudflare.com/workers/testing/vitest-integration/mock-outbound-requests/
- [S13] Known issues (Istanbul only, fake timers, dynamic import, module resolution): https://developers.cloudflare.com/workers/testing/vitest-integration/known-issues/
- [S14] Next.js, How to set up Vitest (updated 2026-11-17): https://nextjs.org/docs/app/guides/testing/vitest
- [S15] Next.js, Testing overview (async Server Components → E2E): https://nextjs.org/docs/app/guides/testing
- [S16] GitHub searches on 2026-12-23 in `cloudflare/workers-sdk` (`createTestHarness opennext`, `test-server next.js`, `vitest-plugin next.js`) and `opennextjs/opennextjs-cloudflare` (`vitest`). No testing guide or support issue found. Negative evidence.
- [S17] opennextjs-cloudflare issue #1209 "Replace manual Cloudflare test mocks with Cloudflare Workers Vitest integration": https://github.com/opennextjs/opennextjs-cloudflare/issues/1209
- [S18] OpenNext, Develop and deploy: https://opennext.js.org/cloudflare/howtos/dev-deploy
- [S19] OpenNext, Get started (scripts, `initOpenNextCloudflareForDev`): https://opennext.js.org/cloudflare/get-started
- [S20] D1 SQL statements (FTS5 incl. `fts5vocab`): https://developers.cloudflare.com/d1/sql-api/sql-statements/
- [S21] better-sqlite3 compilation docs (SQLite 3.54.1, `SQLITE_ENABLE_FTS5`): https://github.com/WiseLibs/better-sqlite3/blob/master/docs/compilation.md
- [S22] D1 limits (100 bound parameters, 1,000 queries/invocation): https://developers.cloudflare.com/d1/platform/limits/
- [S23] Better Auth Test Utils plugin: https://better-auth.com/docs/plugins/test-utils
- [S24] Cloudflare Access service tokens: https://developers.cloudflare.com/cloudflare-one/access-controls/service-credentials/service-tokens/
- [S25] Playwright TestOptions (`extraHTTPHeaders`, `baseURL`): https://playwright.dev/docs/api/class-testoptions
- [S26] Worker Previews: https://developers.cloudflare.com/workers/previews/
- [S27] Previews, Compare workflows ("Do not use Version URLs for branch or pull request testing"): https://developers.cloudflare.com/workers/previews/compare-workflows/
- [S28] AI SDK Core, Testing (`MockLanguageModelV4`, array `doGenerate`, `doGenerateCalls`): https://ai-sdk.dev/docs/ai-sdk-core/testing
- [S29] AI SDK Core, Generating structured data (`NoObjectGeneratedError`): https://ai-sdk.dev/docs/ai-sdk-core/generating-structured-data
- [S30] PROBE, 2026-12-23: wrangler 4.177.0 `getPlatformProxy({ persist: false })` with one local D1 binding, plus better-sqlite3 13.2.0 in memory, Node 22.23.4. Ran: an INSERT with 101 bound parameters; FTS5 create + MATCH; a `batch()` of two INSERTs where the second breaks a UNIQUE constraint, then a row count; `SELECT sqlite_version()`. Results are quoted in §3.
- [S31] Vitest, Browser Mode guide: https://vitest.dev/guide/browser
- [S32] Vitest, Why Browser Mode: https://vitest.dev/guide/browser/why
- [S33] Vitest, Component Testing (`vitest-browser-react`, Testing Library bridge): https://vitest.dev/guide/browser/component-testing
- [S34] @opennextjs/cloudflare CHANGELOG (1.21.1 raises the Next.js floor to 15.5.31 / 16.5.2): https://github.com/opennextjs/opennextjs-cloudflare/blob/main/packages/cloudflare/CHANGELOG.md
- [S35] Workflows local development: https://developers.cloudflare.com/workflows/build/local-development/
- [S36] Workflows docs index ("Test Workflows" links to the test-APIs section): https://developers.cloudflare.com/workflows/llms.txt
- [S37] Test server integrations (MSW, Playwright fixture): https://developers.cloudflare.com/workers/testing/test-server/integrations/
- [S38] workers-sdk issue #17153 (inline snapshots written to the wrong test, Vitest 5.1.1+): https://github.com/cloudflare/workers-sdk/issues/17153
- [S39] workers-sdk PR #17568 (pass module source maps to workerd with Vitest 5.1.1+), open: https://github.com/cloudflare/workers-sdk/pull/17568
- [S40] workers-sdk issue #16252 (Vitest 5: CJS dependency loaded as ESM), open: https://github.com/cloudflare/workers-sdk/issues/16252
- [S41] workers-sdk closed issues #16237, #16238, #16248, #16331, #16668, #16850 (Vitest 5.x fixes, Oct–Nov 2026): https://github.com/cloudflare/workers-sdk/issues?q=vitest-plugin+vitest+5
- [S42] opennextjs-cloudflare CLI source, `preview` command runs `wrangler dev`: https://github.com/opennextjs/opennextjs-cloudflare/blob/main/packages/cloudflare/src/cli/commands/preview.ts ; command list: https://github.com/opennextjs/opennextjs-cloudflare/tree/main/packages/cloudflare/src/cli/commands
- [S43] Test server, prepare test state (`applyD1Migrations`, `getEnv`): https://developers.cloudflare.com/workers/testing/test-server/prepare-test-state/
- [S44] D1 Database API (`batch()` semantics): https://developers.cloudflare.com/d1/worker-api/d1-database/
- [S45] Drizzle SQLite Batch API ("libSQL and Cloudflare D1 drivers"): https://orm.drizzle.team/docs/sqlite/batch-api (via https://orm.drizzle.team/llms-full/sqlite.txt)
- [S46] Playwright Authentication (setup project, `storageState`): https://playwright.dev/docs/auth
- [S47] Workers, Cloudflare Access (destinations, policy options, WebSocket limitation): https://developers.cloudflare.com/workers/configuration/cloudflare-access/
- [S48] Version URLs / previews configuration: https://developers.cloudflare.com/workers/configuration/previews/
- [S49] Previews examples (GitHub Actions with `--json`): https://developers.cloudflare.com/workers/previews/examples/
- [S50] Previews, Resources and isolation (Workflow bindings use the deployed Workflow): https://developers.cloudflare.com/workers/previews/resources/
- [S51] Playwright Accessibility testing: https://playwright.dev/docs/accessibility-testing
