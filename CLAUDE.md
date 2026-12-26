# Jobdash

A job-search dashboard on Cloudflare: Next.js 16 through OpenNext (`apps/web`) and a daily ingest Workflow (`apps/ingest`), sharing D1 and R2. "Jobdash" is a working name; `jobdash` stays the internal one.

## Where code goes

`apps/web`, `apps/ingest` → `packages/core` → `packages/db`

- Logic and queries go in `core`, one folder per feature, behind `core.as(actor)` (users) or `core.system()` (ingest, scripts). Routes and the Workflow stay thin.
- `db` holds the schema, migrations and client factory only.
- Apps import `@jobdash/core`, `@jobdash/core/schemas` and `@jobdash/db/client`. Lint enforces it; `tests/import-rules.test.ts` lists the cases.
- Web uses `core.system()` for one thing: `/api/health`.
- `core.as(actor)` and `defineAction` arrive with issue 0.3. From then on, every Server Function is built with `defineAction`.

## Rules

- Name things with the terms in GLOSSARY.md, exactly.
- Zod at every boundary. JSON columns are validated in `core`.
- Time comes from the injected `clock`, never SQL's `CURRENT_TIMESTAMP`.
- Create clients per request: a Worker can't share I/O between requests.
- Migrations only expand; a drop or rename waits for a later deploy (ADR 0012).
- Every auth request goes through `handleAuthRequest`, and pages ask `requireSignedIn()` who is signed in. Better Auth's own errors hold emails and tokens: log them only through `safe-log.ts`.
- The displayed name lives in `apps/web/src/brand.ts`, the public address in `APP_URL` in `apps/web/wrangler.jsonc`.
- The repo is public, CI logs included. CONTRIBUTING.md lists what never enters it. `wrangler preview --json` prints the account owner's email: pipe it, never print it.

## Commands

`pnpm dev`, `pnpm lint`, `pnpm typecheck`, `pnpm test`; one test file: `node --test tests/<name>.test.ts`. After a schema change: `pnpm db:generate --name <what_changed>`, then `pnpm db:migrate:local`. `pnpm db:bootstrap-owner --env local` creates the owner.

## Tests

Confirm a ticket's seams with the owner, then write the test first. Tests sit at the seam and take expected values from ADRs or literals. `tests/` runs on Node's test runner; `tests/support/test-auth.ts` gives a migrated in-memory D1 and a browser with cookies. Issue 0.3 adds the Vitest and Playwright tiers of ADR 0024.

## Gotchas

- `pnpm build` fails on Windows: OpenNext needs symlinks. Build in CI or WSL. `pnpm dev` works everywhere.
- Copy each `.dev.vars.example` to `.dev.vars` first; without it, local runs behave like production.
- `apps/web/wrangler.jsonc`: `previews` inherits no bindings, so add each new one twice. The same goes for `env.preview` in `apps/ingest`.
- `web` binds to `ingest`'s Workflow, so deploy `ingest` first.
- Call `wrangler` directly when you parse its `--json`; `pnpm exec` adds a line to stdout.

## Read when

- Starting a ticket: its GitHub issue, the ADRs it names, and CONTRIBUTING.md for the definition of done.
- Changing a decision: its record in `docs/adr/`, in the same pull request.
- Building a screen: DESIGN.md, and PRODUCT.md for tone and audience.
