# Jobdash

A job-search dashboard on Cloudflare: Next.js 16 through OpenNext (`apps/web`) and a daily ingest Workflow (`apps/ingest`), sharing D1 and R2. "Jobdash" is a working name; `jobdash` stays the internal one.

## Where code goes

`apps/web`, `apps/ingest` → `packages/core` → `packages/db`

- Logic and queries go in `core`, one folder per feature, behind `core.as(actor)` (users) or `core.system()` (ingest, scripts). Routes and the Workflow stay thin.
- `db` holds the schema, migrations and client factory only.
- Apps import `@jobdash/core`, `@jobdash/core/schemas`, `@jobdash/core/fit` (market fit's formula, without Zod, for the browser too), `@jobdash/core/completeness` (what a CV still lacks, likewise), `@jobdash/core/years` (where a skill was used, and the years to suggest, likewise) and `@jobdash/db/client`. User-owned tables have one owner module in `core`, and only it imports their schema file (Better Auth's tables have two: `access` and `users`). Lint enforces both; `eslint-rules/import-boundaries.test.ts` lists the cases.
- Web uses `core.system()` for one thing: `/api/health`. Sign-up, which has no session yet, uses `core.visitor()`.
- An account is deleted only by `purgeUser` in `core/users`. A new table that holds a user's ID without a foreign key is cleared there. A new table with user data also joins the data export, or is left out with a reason: `account/export-data.test.ts` lists them, and finds a new one by its foreign key or `…user_id` column. A new column is added to the export by hand. Every night the ingest run deletes guests who were away for 31 days (`expireGuests`).
- Facades go in `packages/core/src/facades.ts`. Each method checks `can(actor.role, …)`.
- Every Server Function is `export const name = defineAction({ capability, input, fresh? }, handler)`. Lint refuses any other export.

## Rules

- Name things with the terms in GLOSSARY.md, exactly.
- Zod at every boundary. JSON columns are validated in `core`.
- Time comes from the injected `clock`, never SQL's `CURRENT_TIMESTAMP`.
- Create clients per request: a Worker can't share I/O between requests.
- Migrations only expand; a drop or rename waits for a later deploy (ADR 0012).
- Every auth request goes through `handleAuthRequest`, and pages ask `requireSignedIn()` who is signed in. Better Auth's own errors hold emails and tokens: log them only through `safe-log.ts`.
- Texts live in `apps/web/messages/`. A client component's group must be listed in `app/layout.tsx`, which every visitor receives; a page that needs a large group gives its own group to a provider around the component. No Zod in client components (ADR 0015).
- Colours, sizes and corners come from the tokens in `app/globals.css`: Tailwind's own are off.
- An admin page calls `requireOwner()` in the page and in `generateMetadata`, not only in the layout.
- A source's daily request budget and whether it needs a written permission are in `packages/core/src/sources/rules.ts` (ADR 0019).
- A source is purged by the ingest Workflow only, never beside a run: `core/ingest/one-at-a-time.ts` holds both checks. A new table that points at a job or a posting is handled in `purge-source.ts`.
- Every run prunes before it ends (`core/ingest/prune.ts`): texts 90 days after the job closed, run records after a year. A source's limit on closed postings is in `sources/rules.ts`.
- The displayed name lives in `apps/web/src/brand.ts`, the public address in `APP_URL` in `apps/web/wrangler.jsonc`.
- The repo is public, CI logs included. CONTRIBUTING.md lists what never enters it. `wrangler preview --json` prints the account owner's email: pipe it, never print it.

## Commands

`pnpm dev`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm i18n:check`; one test file: `pnpm test <part of its path>`; one tier: `pnpm test --project workerd|component|node`. Browser tests need `pnpm exec playwright install chromium` once. Journeys: `pnpm e2e:build`, then `pnpm e2e` (Linux or WSL). After a schema change: `pnpm db:generate --name <what_changed>`, then `pnpm db:migrate:local`. `pnpm db:bootstrap-owner --env local` creates the owner, `pnpm db:seed --env local` 300 fictional jobs, a guest and a member. `pnpm ingest:run --env local` starts a run (needs `pnpm dev`). `pnpm sources:validate-board <ats>:<slug>` checks a board of `apps/ingest/config/companies.ts`, with one real request.

## Tests

Confirm a ticket's seams with the owner, then write the test first. Tests sit next to the code, at the seam, and take expected values from ADRs or literals (ADR 0024).

- `packages/*` and `apps/ingest`, `*.test.ts`: workerd with real D1 and R2, through `testCore(env)` from `@jobdash/core/testing`. No inline snapshots.
- `apps/web/src/{features,ui}`, `*.test.tsx`: components in Chromium.
- `apps/web/src/server`, `scripts`, `eslint-rules`, `*.test.ts`: Node.
- `apps/web/e2e/journeys`, `*.spec.ts`: the built app, in English and Italian. Import `test` from `e2e/fixtures.ts`: it fails on a CSP violation or a request to the internet. `signInAs(role)` skips the sign-in pages.

In the workerd tier, create rows with the factories and assert only on those; never `reset()`. Outside production a run reads `apps/ingest/src/adapters/<source>/fixtures/`, never the live source; `pnpm fixtures:record` makes the feeds'. Company boards read the fictional companies' own, which are written by hand, and `pnpm check:fixtures` refuses a fixture that names a real one. Mock only `clock`, `ids`, the AI models, and `fetch` through MSW. Every facade method needs a case in `packages/core/src/isolation.test.ts`, or the type check fails.

`*.e2e.ts` files are routes only in an `E2E=1` build. `pnpm check:bundle` proves that the deployed build has none.

## Gotchas

- `job_fts` is a virtual table: its migrations are written by hand (`pnpm --filter @jobdash/db exec drizzle-kit generate --custom --name <what>`), and whatever changes a job's title, company, role, skills or `closed_at` adds `indexJobs` to its batch.
- The skills and roles are lists in `packages/db/seed`. After an edit: raise the version there, then `pnpm taxonomy:migrate <what_changed>`. `pnpm skills:eval` scores them.
- Drizzle rebuilds a table to add a CHECK to it: write such a migration as `ALTER TABLE … ADD` by hand (`0007`).
- `pnpm build` fails on Windows: OpenNext needs symlinks. Build in CI or WSL. `pnpm dev` works everywhere.
- Copy each `.dev.vars.example` to `.dev.vars` first; without it, local runs behave like production.
- `apps/web/wrangler.jsonc`: `previews` inherits no bindings, so add each new one twice. The same goes for `env.preview` in `apps/ingest`.
- `web` binds to `ingest`'s Workflow, so deploy `ingest` first.
- Call `wrangler` directly when you parse its `--json`; `pnpm exec` adds a line to stdout.

## Read when

- Starting a ticket: its GitHub issue, the ADRs it names, and CONTRIBUTING.md for the definition of done.
- Changing a decision: its record in `docs/adr/`, in the same pull request.
- Building a screen: DESIGN.md, and PRODUCT.md for tone and audience.
