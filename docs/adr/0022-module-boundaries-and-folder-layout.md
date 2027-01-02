# 0022. Module boundaries and folder layout: feature modules in a shared `core`, a scoped data-access entry, thin apps

- Status: Accepted (verified 2026-12-26; extended by [0026](0026-cv-content-schema-cloning-and-active-cv.md): table ownership, `user_pref` in `account`, memoised active CV profile, cross-module statement builders; extended by [0027](0027-ai-feature-catalogue-and-guardrails.md): `core/ai` owns `ai_result`, `Proposal` and `checkGrounding`; per-task prompt constants; amended by [0028](0028-cv-import-pipeline.md): import in two requests, `defineRoute`)
- Date: 2026-12-23
- Amends: [0009](0009-monorepo-pnpm-workspaces.md) (adds `packages/core`; `db` narrows to persistence plumbing)

## Context

[0009](0009-monorepo-pnpm-workspaces.md) fixes a pnpm monorepo with two deployables (`web`, `ingest`) and a shared `db` package, and leaves module boundaries to this record. [0010](0010-environments.md) and [0011](0011-ci-cd-github-actions.md) fix environments and CI/CD. Logic used by both Workers includes scoring ([0020](0020-relevancy-and-market-fit-scoring.md)), skill and role match keys ([0017](0017-skill-extraction-and-normalization.md)), the AI ledger ([0007](0007-ai-sdk-gateway-byok-spend-cap.md)) and the data written by ingestion ([0016](0016-daily-ingestion-sync-design.md), [0019](0019-additional-job-sources.md)). [0018](0018-core-data-model.md) puts all user data behind one user-scoped data-access layer. [0021](0021-roles-capabilities-and-invites.md) requires one static capability map, checked authoritatively in every Server Function and data-access entry point, since layouts don't run for Server Function calls and there is no middleware.

[Research 20](../planning/research/20-testing-on-cloudflare.md) shapes the seams:
- Miniflare D1 enforces the 100-parameter limit and atomic `batch()`; Node SQLite stand-ins don't. R2 also has a faithful local stand-in.
- MSW 3 + `@msw/cloudflare` intercepts global `fetch` in workerd.
- Fake timers don't reach SQLite's `CURRENT_TIMESTAMP`.
- Next.js server code has no workerd unit-test path, so Next.js files must stay thin and logic must live in plain modules.

Code readability is part of the product: a recruiter or an agent should find their way around from the folder names alone. Terms below follow the `codebase-design` vocabulary (module, interface, seam, adapter, depth) and [GLOSSARY.md](../../GLOSSARY.md). Decided in [Decide module boundaries and folder layout](../planning/issues/19-module-boundaries.md).

## Decision

### Workspaces and dependency direction

```
apps/web ─┐
          ├──► packages/core ──► packages/db
apps/ingest┘
```

- **`packages/db`: persistence plumbing only.** Drizzle schema (including Better Auth's generated tables in `schema/auth.ts`), migrations (including the hand-written `job_fts` SQL), the typed D1 client factory, the 100-parameter chunk/`batch()` helper, the typed FTS raw-SQL helper, the enums mirrored as Zod enums (0018), and taxonomy seed data (`seed/`). No business rules.
- **`packages/core`: feature modules.** Each module keeps its pure logic **and** its queries together behind one interface (`<module>/index.ts`):

  | Module | Hides |
  |---|---|
  | `access` | the capability map (`createAccessControl` from `better-auth/plugins/access`), `can(role, capability)`, the fresh-session rule |
  | `invites` | code normalization and SHA-256 hashing, the conditional claim, its release, the limit on wrong codes, derived invite status |
  | `users` (2026-12-28) | the owner's user list, ban, role change and reset link, `purgeUser`, the one deletion path, and guest expiry |
  | `sandbox` (2026-12-29) | the demo persona, `seedSandbox`, its reset and the welcome note's state |
  | `jobs` | search (FTS + Remote/Italy flags + pagination), job detail, attribution, closed-job visibility for the user's own applications |
  | `skills` | match keys, alias lookup, autocomplete over EN/IT labels, the review queue, `localized(row, locale)` |
  | `scoring` | the versioned scoring config, the job-match aggregate, market-fit from `market_stat` |
  | `cv` | CV CRUD, cloning, snapshots, `cv.content` validation, import (draft + proposed skills) |
  | `applications` | saved jobs, application states, Apply next ordering |
  | `insights` | market-stat reads for the insights page |
  | `ai` | provider choice, rate limit, caps and guest pool, reservation/settle, structured output with retry, batch |
  | `ingest` | sync/upsert, linked dedup, close detection and reopen, extraction apply, weight writes, market-stat aggregation, pruning, purge source |

- **`apps/web`** and **`apps/ingest`** depend on `core` (and on `db` only for its client factory). Nothing depends on an app; `core` never imports `web` or `ingest`; `db` never imports `core`.

### The entry point: `createCore(deps)`

- `createCore(deps)` builds the core once per request (web) or per Workflow step (ingest). It has exactly three ways in (two until 2026-12-28):
  - **`core.as(actor)`** returns the user-facing facades (`.jobs`, `.cv`, `.applications`, `.insights`, `.scoring`, `.account`, `.ai`, and `.admin.*` for owner surfaces). Every facade method checks `can(actor.role, …)` and adds the actor's `user_id` to every user-owned query.
  - **`core.system()`** returns system-only operations (`.ingest.*`, extraction, aggregation, `.users.expireGuests`). Only the ingest Worker and the scripts use it, plus web's `/api/health`, which has no user (2026-12-25).
  - **`core.visitor()`** is for someone without a session: check an invite code, claim a use, settle it (2026-12-28), and give a new guest the demo data (2026-12-29). Only Better Auth's set-up in `server/auth` and `db:seed` use it.
- An **actor** is a verified session: user ID, role, whether 2FA passed, and sign-in time (for the 15-minute fresh-session rule). `web/src/server/get-actor.ts` builds it from Better Auth's session.
- Without an actor there is no facade, so a page or Server Function that skips authorization **fails to type-check**. It can't quietly read unscoped data. This is ADR 0021's authoritative data-level check, built into the interface.

### Seams: the `Deps` record

| Dependency | How | In tests |
|---|---|---|
| `db`: D1 via Drizzle | real binding, no port | Miniflare D1 with migrations applied |
| `files`: R2 | real binding, no port | Miniflare R2 |
| `limiter`: Rate Limiting binding | real binding, no port | Miniflare |
| `fetch` | **not injected**: global `fetch` | MSW 3 + `@msw/cloudflare` |
| `models`: `(task, provider) → LanguageModel` | **injected** | `MockLanguageModelV4` |
| `clock`: `{ now(): number }` | **injected**; always bound into SQL as a parameter, never `CURRENT_TIMESTAMP` | fixed or stepping clock |
| `ids`: `{ new(): string }` | **injected** | deterministic sequence |

Every injected seam has two adapters (production and test); nothing else gets a port.

### Ingest: a thin orchestrator

- `apps/ingest` contains:
  - `src/worker.ts`: the cron and fetch handlers;
  - `src/workflow.ts`: the Workflow class, one `step.do` per `core.system()` call or adapter page;
  - `src/adapters/<key>/`: one folder per source (ATS adapters are factories per board, e.g. `ashby({ slug })`), with its raw Zod schema, mapper and recorded fixtures;
  - `src/http.ts`: the central request helper;
  - `config/companies.ts`: the owner-kept ATS company list (0019).
- **Adapter interface:**
  ```ts
  { key, limits, recorded,
    fetchPage(cursor, http): Promise<{ postings: NormalizedPosting[], invalid: number, skipped: number,
                                       next: Cursor | null }>,
    closeAfterMissedRuns, checkOpen? }
  ```
  The raw schema and mapper are internal seams, tested through fixtures. `http` owns the generic User-Agent, `Retry-After`, the request-budget counter and saving raw responses to R2, so no adapter can skip them.
- `NormalizedPosting` and the Workflow payload schema live in `core/ingest`.
- **`web` starts ingest work through a cross-script Workflow binding** (`script_name` on the `workflows` binding), with a typed payload `{ kind: "run" | "purge" | "backfill" | "ai-check", … }`. The manual run, purge source and the LLM backfill always run inside the Workflow. Adapters never enter the `web` bundle. Workflow names are unique per account, so preview `web` binds to a separately named preview ingest Workflow.

### Web: routes thin, features in folders

```
apps/web/src/
  app/
    (public)/      invite, sign-in, sign-up, about
    (app)/         jobs, apply-next, applications, cvs, insights, sources, account, more
    (admin)/admin/ ingest, review-queue, sources, companies, users, invites, ai-settings
  features/<feature>/   components/, actions.ts   (mirrors the core modules)
  ui/                   restyled shadcn/Radix primitives
  server/               auth/ (Better Auth instance), get-deps.ts, get-actor.ts, define-action.ts
  i18n/
messages/en.json, messages/it.json
```

- Route files only compose feature components and read data through `core.as(actor)`. One layout per route group runs ADR 0021's UX-only check (`(admin)` answers 404).
- **Every Server Function is built with `defineAction`:**
  ```ts
  defineAction({ capability, input: zodSchema, fresh?: true }, async (core, input) => …)
  ```
  It resolves the actor, answers a generic "not found" without the capability, enforces the fresh session when asked ("sign in again"), parses the input, calls the handler with a scoped core, and maps the outcome to an `ActionResult`. A custom ESLint rule fails CI when a `"use server"` file exports anything not built with `defineAction`. The facades check the capability a second time.
- The Better Auth instance lives in `server/auth/`. Its hooks (`hooks.before`, `databaseHooks.user.create.before/after`) stay thin and call `core/invites` and `core/access`.
- **CV export** runs client-side (0005): `@react-pdf/renderer` templates in `features/cv/pdf/`, typed by `CvContent` from `@jobdash/core/schemas`. **CV import** ([0028](0028-cv-import-pipeline.md)) is two calls: `core.as(actor).cv.importFile(file)` checks the file, records `cv_import` and saves the original to R2; `cv.readImport(id, …)` extracts the text, calls `ai.generate` and saves the draft. Both are route handlers built with `defineRoute` (the checks of `defineAction` plus a same-origin check), because Server Functions cap bodies at 1 MB and run one at a time per tab. Nothing is saved as a CV until the user confirms.

### The AI module

- One call for user and system tasks:
  ```ts
  ai.generate({ task, schema, prompt, actor | "system" })
    → Result<{ object, usage }, "cap_reached" | "rate_limited" | "invalid_output">
  ```
  Steps, in order:
  1. Rate-limit check.
  2. Reserve against every cap: per user per day and per 30 days, the guest pool, the global cap.
  3. Pick the provider: a pinned task beats the user override, which beats the owner default.
  4. Make the structured call, with one retry on invalid output.
  5. Settle every attempt, or release the reservation.
- Batch: `ai.batch.submit(task, items)` and `ai.batch.collect(batchId)` reserve and settle across a Workflow sleep (0017).
- Prompts and their output schemas live **with their feature** (e.g. `core/skills/extraction-prompt.ts`), each with a version string. Feature code never touches a provider, a price or a cap.

### Conventions

- **Errors:** expected domain failures return a small hand-rolled `Result<T, E extends { code: string }>`. Examples: invite invalid, cap reached, pool too small, validation failed. Bugs and infrastructure failures throw. `defineAction` maps both to an `ActionResult` carrying an i18n message key, never an internal message. No library.
- **Zod at every boundary:**
  - **Raw source items:** inside each adapter.
  - **`NormalizedPosting` and the Workflow payload:** `core/ingest`.
  - **Enums:** `db/schema`.
  - **JSON columns:** `db` types them as text, and the owning core module validates on every read and write.
  - **Server Function inputs:** in each feature's `schemas.ts`, published through the client-safe entry `@jobdash/core/schemas`, so forms reuse them.
  - **AI outputs:** next to their prompt.
  - **Environment variables:** one `src/env.ts` per app, parsed at startup. Binding types come from `wrangler types`.
- **Import rules, enforced three ways:**
  1. **`package.json` `exports` maps.** `core` exposes only `.` (`createCore` and types), `./schemas` (client-safe), `./fit` (client-safe; 2026-12-31: market fit's formula alone, so the CV page moves the figure with each edit by the function the server uses), `./completeness` (client-safe; 2027-01-01: what a CV still lacks, so the editor counts it with each key by the function the server has), `./years` (client-safe; 2027-01-01: where a skill was used, and the years its jobs come to) and `./testing` (clock and id fakes, seed helpers). `db` exposes `./client` and one entry per schema module, such as `./schema/auth` (2026-12-26: no `./schema` barrel, so the import says whose tables are used). Deep imports don't resolve.
  2. **ESLint `jobdash/import-boundaries`** (2026-12-25: our own small rule, because `no-restricted-imports` misses dynamic imports and relative paths into another workspace):
     - `apps/*` can't import `drizzle-orm` or `@jobdash/db/schema`;
     - `"use client"` files and `components/` can import only `@jobdash/core/schemas`, `@jobdash/core/fit`, `@jobdash/core/completeness`, `@jobdash/core/years` and types;
     - only the Workflow imports the adapters.
  3. **The `defineAction` rule.**

  `server-only` goes in `web/src/server/` and actions, **not** in `core`, where it would throw inside the ingest Worker.
- **i18n:**
  - Messages live in `apps/web/messages/{en,it}.json`, namespaced by feature, with keys typed through next-intl's `AppConfig`.
  - `pnpm i18n:check` fails CI when the EN and IT key sets differ.
  - `core` never returns user-facing text, only codes. Catalog labels go through `localized(row, locale)`, falling back to English. (2026-12-27: there is no such helper. `core` returns both labels, the English one where there is no Italian one, and the component picks.)
- **Scripts:**
  - Root `scripts/`, run as root pnpm scripts: `db:bootstrap-owner`, `db:seed`, `ingest:run`, `sources:validate-board`, `skills:eval`, `i18n:check`.
  - `db:bootstrap-owner` hashes the password with Better Auth's exported hasher and writes through `wrangler d1 execute` (0021).
  - The extraction eval set lives in `packages/core/src/skills/fixtures/` (2026-12-27: with the other fixtures, so that `check:fixtures` reads it).
- **Naming:**
  - npm scope `@jobdash/*`, kept as the internal name whatever the app ends up being called (2026-12-25).
  - kebab-case file names.
  - Named exports only, except where Next.js requires a default export.
  - Identifiers use GLOSSARY terms exactly (`posting`, `job`, `actor`, `capability`; never `listing` or `permission`).
  - One feature module = one folder whose `index.ts` is its interface.
  - Tests sit next to the code they test. Suffixes and tiers are decided in [Decide the testing strategy](../planning/issues/21-testing-strategy.md).
- **CLAUDE.md:**
  - One short root CLAUDE.md: commands; the module map and dependency direction; the three import rules; "logic goes in `core`, behind `core.as(actor)` or `core.system()`"; "every Server Function uses `defineAction`"; "use GLOSSARY terms"; "Zod at every boundary; JSON is validated in `core`"; "never `CURRENT_TIMESTAMP`, use `clock`"; pointers to the ADRs, GLOSSARY.md, DESIGN.md and PRODUCT.md.
  - Each workspace gets a short README describing its interface, for readers browsing GitHub.
  - No per-package CLAUDE.md files.

## Alternatives considered

- **Everything shared in `db`.** Rejected: a package named `db` holding scoring, invites and AI caps misleads a reader.
- **`core` for pure logic, `db` for every query (split by layer).** Rejected: each feature would sit in two packages (e.g. the scoring formula in one, its SQL aggregate in the other), which loses locality.
- **Ingest pipeline logic inside `apps/ingest`, importing `db` directly.** Rejected: it breaks the "apps never import Drizzle" rule. Putting it in `core/ingest` means the guards against mass-closing are tested in workerd through one interface.
- **Passing the session to every data-access function, or carrying it in AsyncLocalStorage.** Rejected: both rely on discipline; a scoped facade makes a forgotten check a type error.
- **Ports for D1, R2 and `fetch`.** Rejected: faithful local stand-ins (Miniflare, MSW) exist, so a port would add indirection with no second adapter.
- **`web` importing adapters to run manual ingests, or calling ingest over a service binding.** Rejected: heavy work belongs in the Workflow, with its retries and logs, and adapters stay out of the `web` bundle.
- **Layer folders in `web` (`components/`, `actions/`, `hooks/` at the top).** Rejected: a feature's files would scatter. Feature folders mirror the `core` modules.
- **`neverthrow`, or exceptions everywhere.** Rejected: a library to learn, or expected failures hidden as control flow.
- **dependency-cruiser.** Not needed: `exports` maps plus ESLint cover the rules.
- **Per-package CLAUDE.md files.** Rejected for now: one root file is easier to keep true at this size.

## Consequences

- **Extended by [0026](0026-cv-content-schema-cloning-and-active-cv.md):** every user-owned table has one owner module (Better Auth's tables are shared by `access` and `users` since 2026-12-28; `cv`: `cv`, `cv_skill`, `cv_snapshot`, `cv_import`; `account`: `user_pref` and `exportData()`, with each module contributing `exportFor(userId)`). `core.as(actor)` holds a lazy, memoised `activeProfile()` that `jobs`, `applications` and `insights` use implicitly; `scoring` takes a `CvProfile` value and never reads CV tables. Atomic writes across modules use internal statement builders (`cv.snapshotStatements`, `account.activeCvStatements`) joined into the caller's `db.batch()`.

- **Amends [0009](0009-monorepo-pnpm-workspaces.md):**
  - a fourth workspace, `packages/core`;
  - `db` holds persistence plumbing only;
  - ADR 0020's "scoring config in the shared `db` package" becomes `core/scoring`;
  - ADR 0018's "a lint rule or code-review check rejects direct table access from routes" is now the `exports` maps plus `no-restricted-imports`.
- The ingest Wrangler config gains no binding; the web Wrangler config gains a `workflows` binding with `script_name` pointing at the ingest Worker, per environment.
- Testing tiers (unit tests of `core` in workerd with Miniflare, adapter fixture tests, Playwright on the built app) build on these seams; the details belong to [Decide the testing strategy](../planning/issues/21-testing-strategy.md).
- **Verified:**
  - ~~the cross-script Workflow binding works in local dev with both Workers running~~ **Yes** (2026-12-25): two processes, with `wrangler dev` for ingest and either `next dev` or `wrangler dev` for web. A run started from web completed in ingest;
  - ~~preview `web` binds to a separately named preview ingest Workflow~~ **Yes** (2026-12-25), see [0010](0010-environments.md);
  - ~~the `defineAction` ESLint rule handles Next.js 16's `"use server"` file shapes~~ **Yes** (2026-12-26). The rule was compared with a real `next build` on every shape:
    - The build already refuses classes, plain constants, re-exports, `export *` and sync functions.
    - It accepts function and arrow exports, lists and renames, defaults, destructuring, `export let`, and functions with their own `"use server"`. The rule refuses all of these unless the export is `const name = defineAction(…)`.
- **Built 2026-12-26:** `Deps` holds `db`, `files`, `clock` and `ids`. `limiter` and `models` join it with the first AI ticket. `core.as(actor)` returns no facades until issue 1.2.
- **Built 2027-01-02** ([#13](https://github.com/AdrianPaval/jobdash/issues/13), first part): `core/ai` with `core.system().ai.generate(task, prompt)` and `core.as(actor).admin.ai`. `Deps.models` is `(model) => LanguageModel`, because a task names its model; the provider switch ([#31](https://github.com/AdrianPaval/jobdash/issues/31)) will choose between two of them. Both Workers pass `noModels` until they have something to ask. `mockModels()` in `core/testing` is the other adapter, and the journeys prove that it runs in the OpenNext build. A feature of ours calls `generate` in core with its actor; there is no facade for it.
- **Built 2026-12-27:** `core.as(actor).jobs.list()` and `core.system().ingest`. A source's attribution (name, link, `rel`) lives in `core/jobs/attribution.ts` and not with its adapter, because `web` displays it and adapters never enter the `web` bundle. An adapter also has `recorded(url)`: what its source answers outside production. `closures` was to join the interface with closing; `checkOpen` came instead ([#8](https://github.com/AdrianPaval/jobdash/issues/8)).
- **Built 2026-12-27** ([#7](https://github.com/AdrianPaval/jobdash/issues/7)): `jobs.search()` replaces `jobs.list()`, with `jobs.detail()`, `account.scope()` and `account.saveScope()`. `job_fts` is described in `db/schema/job-fts.ts`, outside `schema/index.ts`, or Drizzle would generate a plain table for it. `core/jobs` owns it, and `core/ingest` calls its statement builders. `core/jobs` also reads `source`, for the stale notice.
- **Built 2026-12-27** ([#9](https://github.com/AdrianPaval/jobdash/issues/9)): `adapters/{ashby,greenhouse,lever}` export factories (`ashby(company)`) over a shared `board.ts`, and `boardsOf(companies)` makes an adapter for each line of the list. An adapter has `board` when it reads one. `sources.list()` and `sources.runs()` answer with `feeds` and `ats`, the boards grouped by ATS. `core/jobs` reads `source` for a board's company too. `scripts/validate-board.ts` loads the board adapters, and `scripts/check-fixtures.ts` the company list: with `record-fixtures.ts`, the only imports from an app outside it.
- **Built 2026-12-27** ([#8](https://github.com/AdrianPaval/jobdash/issues/8)): `core/sources` with `sources.list()` (for everybody) and `sources.runs()` (`source:manage`; since 2026-12-30 `admin.sources.list()`, beside `admin.sources.setEnabled()`). It reads the `ingest` and `jobs` tables and never writes them. An adapter also has `closeAfterMissedRuns` and, when its source can say whether a posting is still open, `checkOpen`, which is asked about the postings that the feed left out. `scripts/record-fixtures.ts` uses We Work Remotely's RSS reader. `http` has `getXml` beside `getJson`, and `recorded(url, now)` answers with a `Response`.
- **Built 2026-12-27** ([#50](https://github.com/AdrianPaval/jobdash/issues/50)): `adapters/iprogrammatori`. The XML reader that We Work Remotely had is now `adapters/xml-items.ts`, which both use, and `scripts/record-fixtures.ts` too.
