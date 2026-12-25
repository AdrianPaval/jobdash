Type: grilling
Status: resolved
Assignee: claude (session 2026-12-23, testing strategy)
Blocked by: 18, 19, 20
Map: ../map.md

# Decide the testing strategy

## Question

Given the module map from [Decide module boundaries and folder layout](19-module-boundaries.md), the seed from [Decide recruiter sandbox seeding and the guest account lifecycle](18-sandbox-seeding-and-guest-lifecycle.md), and the tooling facts from [Research: testing Next.js, D1 and Workflows on Cloudflare](20-research-testing-on-cloudflare.md), what is tested how, and what gates a merge?

The answer should cover:
- **Layers per module**: what is a pure unit test (scoring, matching, fingerprints, close detection), what is an integration test against real D1 on workerd (data-access layer, ingest Workflow steps, extraction), and what is a Playwright journey (invite redemption, search and filters, apply next, admin review queue, EN/IT switch).
- **Authorization tests**: how the capability matrix from [Decide roles, capabilities and the invite lifecycle](17-roles-and-invites.md) becomes tests (e.g. one table-driven test per capability per role), and how "a guest never sees another user's data" is proven.
- **Fixtures and seeds**: recorded source responses (ADR 0010), posting/job fixtures, ADR 0017's 100-posting eval set (a test, or a separate eval run?), deterministic clock and IDs, and how one seed serves tests, preview and sandboxes.
- **AI**: mock models by default, and whether any opt-in live test runs (and where, given the spend cap).
- **Non-functional checks**: accessibility (axe against WCAG 2.2 AA, DESIGN.md), i18n key completeness, CSP/security headers (ADR 0015), ADR 0020's job-match query latency, optional visual regression.
- **Preview mechanism (reopens ADRs 0010/0011)**: the research found Cloudflare now advises Worker Previews (`wrangler preview`) over Version URLs for PR testing, but a Preview's Workflow binding and cron still hit production, and `opennextjs-cloudflare upload` still uses Version URLs. Keep Version URLs, switch, or decide after a Phase 0 spike?
- **CI gates and targets**: what runs on PR vs main, coverage thresholds (if any), and how TDD (`tdd` skill) is used at build time.

Output: a new ADR, and updates to ADR 0011 if the pipeline changes.

### Settled by ADR 0023 (take as given)
[Decide recruiter sandbox seeding and the guest account lifecycle](18-sandbox-seeding-and-guest-lifecycle.md) fixed the seed this ticket tests with ([ADR 0023](../../adr/0023-recruiter-sandbox-and-guest-lifetime.md)):
- **One seed:** a versioned demo-persona fixture plus `seedSandbox(userId, { lang, now, ids })` in `core/sandbox`, deterministic with the injected clock and IDs. Sandboxes, `pnpm db:seed` (preview: adds fake users, owner bootstrap, fixture postings/jobs) and tests all use it. Decide how tests consume it (per-test seeding, shared snapshot, …).
- **Seeding picks real jobs at run time:** top 5 open jobs by match for the persona's active CV (Remote/Italy, ≥3 skills, not pending), topped up with external applications when too few qualify. Tests need a job fixture where both paths happen. Fixture skill/role slugs are checked against the curated seed lists by a unit test.
- **Behaviours to cover:** seeding runs in `create.after` for guests only and a seed failure doesn't fail signup; Reset sandbox (guest-only capability `sandbox:reset`, 5/day) deletes the guest's CVs, imports with R2, and applications, keeps auth rows, `invite_redemption` and `ai_usage`; the housekeeping step deletes guests 30 days after `last_active_at` (members and the owner never; banned guests yes; at most 50 per run) through `purgeUser`; a member → guest switch resets `last_active_at`.
- **Journeys:** the guest's first visit (welcome note, "Sandbox · demo CV, real jobs" label, match % showing at once) is a natural Playwright journey after invite redemption.

### Settled by ADR 0022 (take as given)
[Decide module boundaries and folder layout](19-module-boundaries.md) fixed the seams to test through ([ADR 0022](../../adr/0022-module-boundaries-and-folder-layout.md), module map in the [ADR README](../../adr/README.md#module-map)):
- **Test surface:** all business rules and queries live in `packages/core` feature modules behind `createCore(deps)`: `core.as(actor)` (capability-checked, user-scoped facades) and `core.system()` (ingest). Ingest pipeline logic (dedup, close detection, extraction apply, aggregation, purge) is in `core/ingest`, so it is testable in workerd without the Workflow. `apps/ingest` is a thin orchestrator; `apps/web` routes and Server Functions are thin.
- **Seams:** D1, R2 and the Rate Limiting binding are real bindings (Miniflare in tests, no ports); `fetch` is intercepted by MSW, not injected; the AI model resolver, `clock` and `ids` are injected (`@jobdash/core/testing` exports the fakes). SQL never uses `CURRENT_TIMESTAMP`.
- **Authorization:** checked twice: `defineAction` (actor, capability, fresh session, Zod input) at the Server Function edge, and every facade method inside. A custom ESLint rule fails CI when a `"use server"` export isn't built with `defineAction`. The capability map lives in `core/access`.
- **Adapters:** one `fetchPage(cursor, http)` call each, with recorded fixtures next to the adapter; `http` centralizes User-Agent, `Retry-After`, budgets and raw R2 archiving.
- **Results:** expected failures return `Result` codes; `core` returns codes, never text. `pnpm i18n:check` (EN/IT key parity) and `pnpm skills:eval` exist as root scripts; tests sit next to the code they test, and this ticket decides suffixes and tiers.
- **Phase 0 checks added:** the cross-script Workflow binding (web → ingest) in local dev with both Workers running, and preview `web` bound to a separately named preview ingest Workflow; relevant to the preview-mechanism question.

## Answer

Resolved 2026-12-23 by grilling with the owner. The owner accepted every recommendation, in two rounds (17 questions). Full record: [ADR 0024](../../adr/0024-testing-strategy.md); amends [ADR 0010](../../adr/0010-environments.md) and [ADR 0011](../../adr/0011-ci-cd-github-actions.md); new terms in [GLOSSARY.md](../../../GLOSSARY.md) (Testing and delivery).

- **Tiers:** workerd `*.test.ts` (all of `core`, `db`, `ingest`, pure logic included, on real Miniflare D1/R2), component `*.test.tsx` (Vitest browser mode), a small Node project for `web/src/server` (`defineAction`, `get-actor`, auth hooks), Playwright journeys in `apps/web/e2e`. Pages get no unit tests. Vitest 5.1.x pinned, Node 24.15+, inline snapshots banned in workerd; Istanbul coverage reported, no threshold.
- **State and seed:** factories with unique IDs per test, taxonomy applied per file, never `reset()`. One deterministic `buildFixtureCatalog` (fictional companies) serves `db:seed` (300 jobs + owner bootstrap + fake users + `seedSandbox`), the "rich"/"sparse" sandbox scenarios and the 20k-job `bench:match`; a unit test checks fixture slugs.
- **Authorization:** a hand-written matrix test of `can(role, capability)`; a type-exhaustive isolation map (every facade method needs a case proving user B never sees user A's rows); `defineAction` edge tests; guest on `/admin` → 404 in journeys.
- **Ingest:** adapters through MSW with recorded fixtures (re-recorded from the R2 raw archive), no live source calls in CI; `core/ingest` rules on real D1 incl. >100-row chunking per bulk writer and guest expiry; a few Workflow introspection tests for step isolation.
- **AI:** mock models everywhere (incl. e2e); opt-in `test:ai-live` contract tests via the preview Gateway, manual only. The 100-posting set is an **eval**: dictionary stage in CI as a 2-point ratchet against `baseline.json`, LLM stage by hand.
- **Journeys:** full hermetic suite on the built app (`opennextjs-cloudflare preview` + `wrangler dev` ingest, local D1/R2, mock AI), EN + IT, seven P1 journeys (invite → first visit, search, save → Apply next, reset sandbox, account, owner admin, language/theme); later phases add theirs. Sign-in via `testUtils()` behind an `E2E=1`-only test route (absent from production, tested), real UI in journeys 1 and 6. Smoke suite (~5) on the Access-gated preview.
- **Non-functional:** axe (WCAG 2.2 A/AA tags) on every visited page in light and dark, zero violations; keyboard, reduced-motion and 24px target checks; IT project fails on missing messages; header assertions plus a CSP-violation fixture; latency by hand via `bench:match`, not a gate; no visual regression.
- **Preview (reopened 0010/0011):** `web` → Worker Preview per PR (`wrangler preview --env preview`), `ingest` → `wrangler deploy --env preview`, no Version URLs; pending a Phase 0 spike, fallback `deploy --env preview` for both.
- **CI:** PR requires lint/typecheck/i18n, Vitest, eval ratchet, build, hermetic e2e, preview deploy + smoke, with branches up to date; main skips the rerun and does bookmark → migrate → deploy → read-only prod smoke, manual rollback. Playwright `retries: 1`, Vitest none.
- **TDD:** each implementation ticket names its seams first; red → green mandatory for `core`, adapters and `defineAction`; independent expected values (ADR 0020 examples as golden fixtures); mock only `models`/`clock`/`ids` and `fetch`; a testing paragraph in the root CLAUDE.md.
- **Phase 0 checks added:** the hermetic suite green on a Linux runner with the **Worker's** outbound fetch intercepted (fallback: env-configured source URLs to a local fixture server); a `wrangler preview` Preview bound to preview D1/R2 and the named preview ingest Workflow; the `testUtils()` route absent from the production bundle; `MockLanguageModelV4` working inside the OpenNext build with `E2E=1`.
