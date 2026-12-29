# 0024. Testing strategy: three tiers at the core seams, one fixture catalog, hermetic journeys, Workers Previews

- Status: Accepted (verified 2026-12-26; fixture catalog history and `bench:insights` added by [0025](0025-market-insights-catalogue-and-aggregation.md); `pnpm ai:eval` and the guardrail unit tests added by [0027](0027-ai-feature-catalogue-and-guardrails.md); P1's CV journeys added by [Decide how a CV gets into P1](../planning/issues/34-p1-cv.md); 2026-12-25: fictional text in fixtures, per [Decide the final phased ticket breakdown](../planning/issues/35-final-phased-breakdown.md))
- Date: 2026-12-23
- Amends: [0010](0010-environments.md) (preview mechanism, seed contents), [0011](0011-ci-cd-github-actions.md) (pipeline)

## Context

[0022](0022-module-boundaries-and-folder-layout.md) puts every business rule and query in `packages/core` behind `createCore(deps)`, with two entries: `core.as(actor)` and `core.system()`. D1, R2 and the rate limiter are real bindings, `fetch` goes through MSW, and the AI models, clock and IDs are injected. [0023](0023-recruiter-sandbox-and-guest-lifetime.md) fixes one sandbox fixture plus `seedSandbox`, to be reused by preview and tests. [0021](0021-roles-capabilities-and-invites.md) fixes the capability matrix. [0010](0010-environments.md) and [0011](0011-ci-cd-github-actions.md) fix the environments and the pipeline, written against Version URLs.

[Research 20](../planning/research/20-testing-on-cloudflare.md) sets the tooling facts:
- `@cloudflare/vitest-plugin` replaces the deprecated pool package. It needs Vitest 4.1+/5 and Istanbul coverage.
- Miniflare D1 enforces the 100-parameter limit and atomic `batch()`. Storage is isolated per test **file**.
- Workflow introspection exists, and MSW 3 + `@msw/cloudflare` intercepts `fetch`.
- Next.js server code has no workerd unit-test path, so Playwright on `opennextjs-cloudflare preview` is the honest test of pages.
- Better Auth ships `testUtils()`, and `MockLanguageModelV4` handles multi-call AI tests.
- Cloudflare now says not to use Version URLs for PR testing. Use Worker Previews (`wrangler preview`) instead, whose Workflow bindings and crons hit the deployed (production) resources.

Other inputs:
- **Behaviour already promised as tested:** recorded-fixture adapter tests and pure close detection ([0016](0016-daily-ingestion-sync-design.md)), the 100-posting eval set ([0017](0017-skill-extraction-and-normalization.md)), golden scoring fixtures and a latency check on about 20k jobs ([0020](0020-relevancy-and-market-fit-scoring.md)), mock models by default and spend caps ([0007](0007-ai-sdk-gateway-byok-spend-cap.md)), static CSP ([0015](0015-static-security-headers.md)), WCAG 2.2 AA ([DESIGN.md](../../DESIGN.md)).
- **The product angle:** the test suite is part of the portfolio. Its readability and its security story count.

Decided in [Decide the testing strategy](../planning/issues/21-testing-strategy.md).

## Decision

### Tiers

| Tier | Suffix / place | Runs in | Covers |
|---|---|---|---|
| **Workerd** | `*.test.ts` in `packages/core`, `packages/db`, `apps/ingest` | `@cloudflare/vitest-plugin`, real Miniflare D1/R2/rate limiter | all business rules, including pure ones (scoring, fingerprints, close detection), every facade and `core.system()` operation, adapters, the Workflow |
| **Component** | `*.test.tsx` in `apps/web/src/features/**`, `apps/web/src/ui/` | Vitest **browser mode** (Chromium, `vitest-browser-react`) | client components and the shared `ui/` primitives, including `axe.run(container)` |
| **Node (thin web server code)** | `*.test.ts` in `apps/web/src/server/`, `scripts/` and `eslint-rules/` (2026-12-26) | Vitest in Node, faked `getCloudflareContext()` and `next/headers` | `defineAction`, `get-actor`, the Better Auth hooks' wiring |
| **Journey** | `apps/web/e2e/journeys/*.spec.ts`; the preview smoke is in `e2e/smoke/` | Playwright against the built app | pages, auth flows, a11y, i18n, headers/CSP |

- One root `vitest.config.ts` lists the three Vitest projects. Tests sit next to their code. Route files and pages get no unit tests; journeys cover them.
- **Vitest 5.1.x, pinned exactly**, with Node 24.15+ (CI and `.nvmrc`). Inline snapshots are **banned in the workerd tier by a lint rule** until workers-sdk #17153 is fixed. If #16252 (a CommonJS dependency loaded as ESM) hits, use `deps.optimizer` first and fall back to Vitest 4.1.12 only if that fails.
- **Coverage:** Istanbul, reported in the CI job summary and a README badge. **No threshold** gates a merge.

### State, factories and the one seed

- **D1 between tests:** each test creates its own rows through **factories** with unique IDs and asserts only on those rows. Migrations and the curated taxonomy (skills, aliases, roles) are applied once per file in `setupFiles`. The workerd tier **never calls `reset()`**.
- **`@jobdash/core/testing`** exports:
  - the `clock` and `ids` fakes;
  - `testCore({ now })`: `createCore(deps)` over `env.DB` / `env.FILES`, with mock models;
  - factories (`makeUser`, `makePosting`, `makeJob`, `makeCv`, …), writing through `core.system()`, or `db` helpers where no core write exists;
  - `buildFixtureCatalog({ count, seed, now })` (below).
- **The fixture catalog generator:** a seeded PRNG over curated role and skill slugs, a fixed list of **fictional** companies, all three scopes, EN and IT titles. It writes postings, jobs, `job_skill` rows and FTS entries directly, with no ingest pipeline and no AI. Every date is relative to `now`. It serves three uses:
  - **`pnpm db:seed`** (local and preview): migrations + taxonomy + `buildFixtureCatalog({ count: 300 })` + owner bootstrap (fixed fake credentials and a fixed TOTP secret) + fake guest and member, with `seedSandbox` run for the guest.
  - **Sandbox tests:** two named scenarios. **"rich"** has at least 6 qualifying jobs, so all saved jobs and the sent one come from the catalog ([0029](0029-application-tracker.md)). **"sparse"** has fewer than 5, so the remaining saved jobs are topped up with external applications.
  - **`pnpm bench:match`:** `count: 20000`, for ADR 0020's latency check. On a new local database, or with `--database-id` on an empty D1 made for it (2026-12-28).
- A unit test checks every slug in the persona fixture and the generator against the curated seed lists.
- Preview keeps its "Demo data: sample jobs, not real postings" label.

### Authorization tests

1. **The matrix:** a table-driven test of `can(role, capability)` for every role × capability. The expected values come from a **table written out by hand in the test** (ADR 0021's matrix), never derived from `core/access`.
2. **Isolation:** a spec map typed `satisfies Record<keyof UserFacades, IsolationCase>`, so adding a facade method without an isolation case is a **type error** (2026-12-26: `IsolationMap<UserFacades>` in `packages/core/src/isolation.test.ts`; empty until the first facade, with a sample one proving the rule). Each case creates data as user A, then calls the method as user B (guest, member, owner) and expects not-found or an empty result, never A's rows. A matching map covers owner-only facades: a guest or member gets the "not found" code.
3. **Edges:**
   - **Node tests of `defineAction`:** no session, banned, missing capability, stale session where `fresh: true` is set, invalid input. Each case gives the generic result.
     - 2026-12-26: two cases have their own message, because the generic one would leave the owner stuck. A stale session says "sign in again", and is told so only after the capability check passed. Invalid input says so too. No session, a ban and a missing capability all answer the same "not found".
   - **Journeys:** a guest on `/admin/*` gets 404, and the owner without 2FA is redirected.
   - **The `defineAction` ESLint rule** (0022) catches Server Functions that skip the wrapper.

### Ingest

- **Adapters:** each `fetchPage` is tested through MSW with **recorded fixtures** next to the adapter: happy path, malformed item, empty feed, pagination. `http` gets tests for `Retry-After`/429 and the request budget.
  - `pnpm fixtures:record <source>` re-records fixtures from the 14-day raw R2 archive, with no extra live calls. It strips personal data and replaces company names, titles, descriptions and links with fictional ones, because the repo is public. A CI check fails when a fixture contains the name or domain of a company in `config/companies.ts`.
  - CI never calls a live source. The daily production run plus the admin health page is the live canary.
- **`core/ingest` (workerd, real D1):**
  - dedup;
  - close after 2 ok runs (7 for RemoteOK, We Work Remotely, iProgrammatori.it and Jooble), and reopen;
  - the empty-board guard;
  - **one test per bulk writer with more than 100 rows** (proves chunking);
  - pruning, purge source, `purgeUser`;
  - guest expiry: 30 days, at most 50 per run, members and owner exempt, banned guests included.
- **The Workflow:** a few introspection tests (`disableSleeps`, `mockStepError`):
  - a failing source step doesn't fail the others;
  - a failing housekeeping step doesn't affect sync;
  - the cron handler (`createScheduledController`) starts one instance.

### AI

- **Mock models everywhere by default**, through the injected `models` resolver, including Playwright runs on the local build (`E2E=1`). Covered cases:
  - invalid output → one retry, and both calls settled in `ai_usage`;
  - cap reached and guest pool exhausted (no call made);
  - rate-limited.
- **`pnpm test:ai-live`:** opt-in contract tests. Each task's schema round-trips once per provider through the **preview** AI Gateway (about $2 cap, cheap tier). Run only by hand (`workflow_dispatch`), never on PRs or a schedule. (2026-12-26: `pnpm check:ai` came first. It tests the pinned AI SDK, the gateway and one batch per provider, and no task's schema.)
- **Extraction eval (0017) is an eval, not a test.** `pnpm skills:eval`:
  - **Dictionary stage:** runs in CI and fails if precision or recall drops more than **2 points** below the committed `baseline.json`, over all postings or for one language. (2026-12-27: it is a step of the required `test` job, not a job of its own. The set is `packages/core/src/skills/fixtures`.) It works as a ratchet: an improvement updates the baseline in the same PR.
  - **LLM stage:** runs by hand against real models through the preview Gateway. Its report is committed and quoted in the README.

### Journeys

- **Two places:**
  - **Full suite, hermetic**, in CI and locally. It runs against the **built** app: `opennextjs-cloudflare preview` for `web` plus `wrangler dev` for `ingest`, on local D1/R2 seeded by `db:seed`, with sources intercepted and mock AI. If Phase 0 shows `createTestHarness()` runs the OpenNext build, it replaces the two `wrangler dev` processes. (2026-12-26: it does, so it did.)
  - **Smoke suite (about 5 tests)** against the deployed, Access-gated preview, with an Access service token whose headers are scoped to the preview origin with `page.route`. It covers: UI sign-in as the seeded owner and guest, a search, headers and CSP, and the EN/IT toggle.
- **P1 journeys,** each run in EN and again in IT as a separate Playwright project:
  1. **Invite → guest first visit:** link with the code in the fragment → sign up → welcome note, "Sandbox · demo CV, real jobs" label and match % appear at once → dismiss, and it stays dismissed after a reload. Also: a used-up code gets the generic message.
  2. **Search and filters:** FTS query, Remote/Italy toggles (both off = Global), sort, pagination, detail panel with ✓/✗ chips. Includes the keyboard path.
  3. **Save → Apply next:** save (postmark appears), reorder with ▲▼, "Re-sort by match".
  4. **Reset sandbox:** confirm → data reseeded, AI usage unchanged.
  5. **Account:** data export downloads JSON; after deleting the account, sign-in gives the generic failure.
  6. **Owner admin:** TOTP sign-in → review queue (map one term) → issue an invite (code shown once) → user list shows "deletes on". A guest on `/admin` gets 404. (2026-12-28: built from the invite on, in `invites.spec.ts`. "Deletes on" joined on 2026-12-29. The review queue joins with its page.)
  7. **Language and theme:** the EN/IT switch and the theme persist through their cookies; both themes pass axe; nothing is cut off at DESIGN.md's five widths; the rail and the tab bar work by keyboard.
  8. **CV form, as a member:** no CV, so Search shows "—" → create a CV → it becomes active → add skills with the picker, by keyboard → match % and ✓/✗ chips appear on Search. Repeated once at phone width.
  9. **CV form, as a guest:** remove a skill from the demo CV → a job that asks for it shows a lower match % and a ✗ chip → Reset sandbox brings the skill back.

  Journeys 1, 4 and 9 are in `sandbox.spec.ts` (2026-12-29). Journey 4 checks AI usage once #13 adds it.
- Each later-phase implementation ticket (insights, CV builder, tracker, AI) adds its own journey.
- **Signing in:**
  - **Changed 2026-12-26:** there is no `setup` project and no `storageState`. Each Playwright worker starts its own harness with its own empty database, so a saved session would belong to another one. A `signInAs(role)` fixture calls the test route instead, and the setup below applies to it.
  - **Hermetic suite:** a Playwright `setup` project creates the guest, member and owner and saves one `storageState` per role. The owner's TOTP codes come from the seeded secret, computed with `otpauth`.
    - The setup project uses Better Auth **`testUtils()`** on a separate, test-only auth instance. It is reached only through a test route compiled in when `E2E=1`, and a test asserts that the production bundle contains no such route.
    - Journeys 1 and 6 still go through the real sign-up and sign-in UI.
  - **Preview smoke:** UI sign-in only. No test route exists there.

### Non-functional checks

- **Accessibility (WCAG 2.2 AA):**
  - **axe in journeys:** `@axe-core/playwright` runs on every page a journey visits, with tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa` and `wcag22aa`, in **light and dark**. Zero violations allowed. Exceptions are listed one by one with a reason, never disabled wholesale.
  - **Keyboard journey:** DESIGN.md's model (↑ ↓ Home End, Enter/Space, Escape returns focus, "/").
  - **Reduced motion:** a check that it turns off the stamp-in and the sheet slide.
  - **Target size:** a 24px check on the job table and the toolbar.
- **i18n:** `pnpm i18n:check` (key parity), plus the IT Playwright project. Any missing-message warning fails the test.
- **Headers and CSP:** a journey asserts ADR 0015's headers on the built app. A shared Playwright fixture fails any test that logs a `securitypolicyviolation`.
- **Job-match latency:** **not a CI gate**. `pnpm bench:match` on the 20k catalog, run on local and remote D1 (a database made for it, not preview, 2026-12-28) in [#11](https://github.com/AdrianPaval/jobdash/issues/11), and again by hand whenever scoring SQL changes. The numbers are recorded in ADR 0020.
- **Visual regression:** none for now.

### Preview mechanism (amends 0010 and 0011)

- **`web` preview: Workers Previews.** `wrangler preview --env preview --name pr-<n> --json`, under the `preview` Wrangler environment. It is bound to the preview D1 and R2 and to the separately named preview ingest Workflow, with Access on all preview Workers (service-token policy for CI).
- **`ingest` preview:** `wrangler deploy --env preview`, no cron, one shared Worker. A Preview of it would use the production Workflow.
- **The Phase 0 spike passed (2026-12-25)**, so the fallback (`deploy --env preview` for both Workers) isn't used. The command is `wrangler preview --name pr-<n>`: the bindings come from the `previews` block, not from `--env preview` ([0010](0010-environments.md)). Version URLs are not used.
- There is still one shared preview database, so concurrent PRs share data and migrations; that's acceptable for a solo project.

### CI gates (amends 0011)

**Pull request.** All of these are required checks under branch protection on `main`, with "require branches to be up to date" on:

1. `lint`: ESLint, including the `defineAction` rule and the no-inline-snapshot rule; Prettier check; `typecheck`; `i18n:check`.
2. `test`: the workerd, component and Node Vitest projects.
3. `skills:eval`: the dictionary-stage ratchet (a step of `test`).
4. `build`: the OpenNext build of `web`, plus the ingest bundle.
5. `e2e`: the full hermetic Playwright suite (EN + IT, axe, CSP).
6. `preview`:
   - apply preview migrations and run `db:seed` (idempotent);
   - `wrangler deploy --env preview` for ingest;
   - `wrangler preview` for web;
   - post the URL as a PR comment;
   - run the smoke suite.

**Merge to main.** Branches had to be up to date, so the suite doesn't run again. The steps:

1. Build.
2. Time Travel bookmark ([0012](0012-expand-contract-migrations.md)).
3. Production migrations.
4. `wrangler deploy` both Workers.
5. **Production smoke** (read-only): sign-in page 200 (2026-12-27; `/` only redirects), headers and CSP present, sign-in page renders, no test route.

If the smoke fails, the job fails loudly. Rollback is a deliberate manual `wrangler rollback`, since migrations are expand-only.

**Retries:** Playwright `retries: 1` in CI with a trace on the first retry and a flaky-test list in the job summary. Vitest has no retries.

**Manual workflows:** `test:ai-live`, the LLM-stage eval, and `fixtures:record`.

### TDD at build time

- Every implementation ticket names its **seams under test** up front, each with a one-line note on what it catches. The usual seams are a `core.as(actor)` / `core.system()` method, an adapter's `fetchPage`, a component, or a journey. The agent confirms them before writing tests (`tdd` skill).
- **Red → green** in vertical slices at those seams is mandatory for `core`, adapters and `defineAction`. Components and journeys are written alongside the code.
- Expected values come from independent sources: ADR worked examples (ADR 0020's examples become golden fixtures), recorded responses, literal tables. They are never recomputed the way the code computes them.
- Mock only the injected `models`, `clock` and `ids`, plus `fetch` through MSW. Never a `core` module.
- Refactoring happens at review (`code-review`), not inside the loop.
- The root CLAUDE.md gets one testing paragraph: tiers and suffixes, "factories, not `reset()`", the mocking rule, "every facade method needs an isolation case", no inline snapshots.

```mermaid
flowchart LR
  pr["Pull request"] --> lint["lint · typecheck · i18n"] & test["Vitest: workerd · component · node"] & eval["skills:eval (dictionary)"]
  pr --> build["OpenNext build"] --> e2e["Playwright, hermetic (EN+IT, axe, CSP)"]
  lint & test & eval & e2e --> prev["preview: migrate + seed → deploy ingest --env preview → wrangler preview web"] --> smoke["smoke on preview (Access token)"]
  smoke --> merge["merge to main"] --> prod["bookmark → migrate → deploy both → prod smoke"]
```

## Alternatives considered

- **A separate Node project for pure logic.** Rejected: a second config and a "which tier?" choice on every test, for a small speed gain.
- **jsdom for components.** Rejected: browser mode is more faithful, and CI needs Chromium anyway.
- **better-sqlite3 or libSQL as a fast D1 stand-in.** Rejected (research 20): it hides the 100-parameter and `batch()` bugs ADR 0003's rules exist to prevent.
- **`reset()` between tests, or one shared world per file.** Rejected: slower and serial, or tests coupled through shared rows.
- **Building the seed by running recorded fixtures through `core/ingest`.** Rejected: extraction would need per-posting fake AI output, tying the seed to pipeline internals.
- **A matrix test derived from the capability map.** Rejected: it passes by construction.
- **Live AI tests on PRs or weekly.** Rejected: spend for little signal. Manual only.
- **The eval set as a test with mocks.** Rejected: with mocks it measures nothing.
- **All journeys against the deployed preview.** Rejected: slower, flaky on a shared database, and blind to failures before deploy.
- **UI sign-in in every journey.** Rejected: slower and repetitive. The real UI path is still covered once in journeys 1 and 6.
- **Coverage thresholds.** Rejected: they invite tautological tests. The exhaustive authorization maps and TDD carry the story.
- **A latency gate in CI.** Rejected: CI timing is noisy.
- **Visual regression.** Deferred: font rendering differs across operating systems, and the churn outweighs the catch for one developer.
- **Keeping Version URLs (`versions upload`).** Rejected: Cloudflare advises against them for PR testing.
- **Automatic rollback on a failed prod smoke.** Rejected: a code rollback should be deliberate.

## Consequences

- **Amends [0010](0010-environments.md):** preview `web` is a Worker Preview per PR, and preview `ingest` is a deployed Wrangler environment with no cron. The preview seed is `db:seed` (catalog generator + owner bootstrap + fake users + `seedSandbox`).
- **Amends [0011](0011-ci-cd-github-actions.md):** the pipeline above. The CI secrets add the Access service token (ID and secret) to the Cloudflare API token.
- **Extends [0022](0022-module-boundaries-and-folder-layout.md):** `@jobdash/core/testing` gains `testCore`, factories and `buildFixtureCatalog`. The root scripts gain `test`, `e2e`, `e2e:smoke`, `bench:match`, `fixtures:record` and `test:ai-live`. Suffixes and tiers are fixed here.
- **Extends [0020](0020-relevancy-and-market-fit-scoring.md):** its latency check runs as `pnpm bench:match`.
- New dev dependencies: `@cloudflare/vitest-plugin`, `@vitest/coverage-istanbul`, `@vitest/browser-playwright`, `vitest-browser-react`, `@playwright/test`, `@axe-core/playwright`, `axe-core`, `msw` + `@msw/cloudflare`, `otpauth`.
- **Verified in Phase 0** (in addition to research 20's three checks: the test server on the OpenNext build, `wrangler preview` on the OpenNext build, Better Auth in the workerd test pool):
  - ~~the full hermetic Playwright suite runs green in a GitHub Actions Linux runner against `opennextjs-cloudflare preview` + `wrangler dev` ingest, **with the Worker's outbound fetch intercepted**. `msw/node` patches only the Playwright process. Fallback: point source base URLs at a local fixture server through env vars~~ **Yes** (2026-12-26), with `createTestHarness()` in place of the two processes, see below;
  - ~~a `wrangler preview` Preview binds to the preview D1/R2 and the named preview ingest Workflow~~ **Yes** (2026-12-25);
  - ~~the `testUtils()` test route is absent from the production bundle~~ **Yes** (2026-12-26): `pnpm check:bundle` finds no trace of it in the production build. CI also runs it on the journeys' build, where it must find the route;
  - ~~`MockLanguageModelV4`, injected through `models`, works inside the OpenNext build when `E2E=1`~~ **Yes** (2026-12-26), in a throwaway route that built the mock itself. `models` doesn't exist yet: the first AI ticket adds it to `Deps` and proves the injection.

## Verified (2026-12-26)

Details and sources: [research for build 0.3](../planning/research/build-0.3-test-harness.md).

- **`createTestHarness()` runs the OpenNext build.** Both Workers run in one process, share one D1, and a run started from web completes in ingest. It starts in about 3 seconds, on a random port, and keeps nothing.
- **Outbound `fetch` of both Workers goes through the harness's Node process,** so `msw/node` intercepts it there. Neither `wrangler dev` nor `opennextjs-cloudflare preview` can do that. The Vitest Node project uses the same guard, the workerd project refuses every request in its `outboundService`, and Chromium resolves no host but localhost.
- **MSW 3 renamed `onUnhandledRequest` to `onUnhandledFrame`** and ignores the old name, which Cloudflare's docs still show. Its `"error"` setting lets addresses that look like files (`.json`, `.xml`) through, so ours is a function that refuses everything.
- **Better Auth's hashing, its Drizzle adapter and `testUtils()` work in the workerd pool.** The auth tests stay in the Node project, next to the code in `apps/web`.
- **`pageExtensions` keeps the test route out of a normal build:** `route.e2e.ts` is a route only when `E2E=1`. It also answers 404 unless `APP_ENV` is `local`.
- The journeys meet the real sign-in rate limit. A journey that needs many sign-ins uses `signInAs`; the limit is never loosened for tests.
- **Built 2026-12-27** ([#9](https://github.com/AdrianPaval/jobdash/issues/9)): `pnpm check:fixtures`, in the lint job. The boards' fixtures are written by hand in the shape of the real answers, not recorded. In the labelled postings of `skills:eval` a company's name may stand when it is also a skill, such as Datadog; its website may not.
- **Built 2026-12-27:** `buildFixtureCatalog`, `db:seed`, `fixtures:record`, `@msw/cloudflare` and Jobicy's fixtures.
  - The catalog holds companies, jobs, postings and FTS rows. Since 2026-12-27 also roles, levels and `job_skill` rows.
  - `db:seed` writes only the catalog, over fixed ids, so running it again moves the dates up to today and never touches the preview's owner. It refuses production. Since 2026-12-29 it also replaces a guest, with the demo data, and a member.
  - `fixtures:record` works from a saved response or a raw copy in R2, never from the source. It writes nothing if real text is left, or if the source has a field it doesn't know.
  - Two journeys cover the list: with the catalog, and after a run that the owner starts, which reads the recorded fixtures.
- **Not here yet:** the preview smoke's sign-in as a seeded owner and guest. Until then the browser smoke checks the sign-in page, a refused password and the security policy, and `pnpm smoke` checks the headers. The coverage summary is in the CI job summary; the README badge is not built. The matching map for owner-only facades comes with the first of them. (2026-12-28: it came with `admin.invites` and `admin.users`, as the `ownerOnly` cases of the same map.)
