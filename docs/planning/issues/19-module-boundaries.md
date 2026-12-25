Type: grilling
Status: resolved
Assignee: claude (session 2026-12-23, module boundaries)
Blocked by: 17
Map: ../map.md

# Decide module boundaries and folder layout

## Question

ADRs 0009–0011 fix the repo shape (pnpm monorepo with `web`, `ingest` and `db` workspaces), the environments and CI/CD. Inside those workspaces, what are the modules, what does each one's interface hide, and where do the seams sit? Consult the `codebase-design` skill. Code readability is part of the product (map Notes), so the layout must also be easy for a recruiter or an agent to navigate.

The answer should cover:
- **Shared domain logic**: scoring (ADR 0020), skill and role matching (ADR 0017), dedup fingerprints and close detection (ADR 0016) are used by both `web` and `ingest`. Do they live in `db`, in a new shared package (e.g. `core`), or elsewhere? Does ADR 0009 need amending?
- **Deep modules and their interfaces**: the user-scoped data-access layer (ADR 0018) and how it carries the capability rules from [Decide roles, capabilities and the invite lifecycle](17-roles-and-invites.md); the source adapter interface (ADR 0016/0019); the extraction pipeline; the AI provider module and usage ledger (ADR 0007); CV import/export; i18n messages.
- **Seams for testing**: D1, R2, `fetch` to sources, AI models, the clock and ID generation. Which are injected, and how?
- **Next.js layout**: route groups (app vs admin), where Server Functions live, feature folders vs layers, and how page-level authorization checks are kept from being forgotten without middleware.
- **Conventions**: naming, the Zod schema location at each boundary, error handling and result types, import rules (e.g. lint rules stopping `web` UI code from importing Drizzle directly), and what CLAUDE.md records.

Output: a new ADR plus a short module map (diagram or table) in the ADR README.

### Settled by ADR 0021 (take as given)
[Decide roles, capabilities and the invite lifecycle](17-roles-and-invites.md) fixed the rules this layout must carry ([ADR 0021](../../adr/0021-roles-capabilities-and-invites.md)):
- **One static capability map** (role → capabilities, built with the admin plugin's `createAccessControl`), checked as `can(session, "<capability>")`. Decide which module owns it and how the data-access layer and Server Functions consume it.
- **Two route groups:** `(app)` (session required) and `(admin)` (admin + passed 2FA; answers 404 to others). Layout checks are UX only; the authoritative check runs in every Server Function and data-access entry point. Some owner actions also need a **fresh session** (15 min).
- **Public pages** outside both groups: the invite page (reads the code from the URL fragment) and sign-up (needs the invite ticket cookie).
- Invite gating lives in Better Auth hooks (`hooks.before`, `databaseHooks.user.create.before/after`); the AI ledger checks per-role caps and the guest pool before each call; a per-user provider override sits next to the owner's default.
- A `db:bootstrap-owner` script per environment (where it lives in the monorepo is yours to decide).

## Answer

Resolved 2026-12-23 by grilling with the owner. The owner accepted every recommendation, in two rounds. Full record: [ADR 0022](../../adr/0022-module-boundaries-and-folder-layout.md); module map in the [ADR README](../../adr/README.md#module-map); new terms in [GLOSSARY.md](../../../GLOSSARY.md) (Code structure).

- **Workspaces:** `apps/web` and `apps/ingest` → `packages/core` → `packages/db`, never the reverse (amends ADR 0009). `db` is persistence plumbing only. `core` holds feature modules (`access`, `invites`, `jobs`, `skills`, `scoring`, `cv`, `applications`, `insights`, `ai`, `ingest`), each keeping its logic and queries together. Scoring, match keys, fingerprints and close detection all live in `core`.
- **Data access:** `createCore(deps)` has two entries: `core.as(actor)` (facades that check the capability and scope every query to the actor's user ID) and `core.system()` (ingest only). Without an actor there is no facade, so a skipped check fails to type-check. `core/access` owns the capability map. Better Auth's instance lives in `web/src/server/auth`; its hooks call `core/invites`.
- **Seams:** D1, R2 and the rate limiter are real bindings (Miniflare in tests); `fetch` isn't injected (MSW); the AI model resolver, clock and ID generator are injected. SQL never uses `CURRENT_TIMESTAMP`.
- **Ingest:** a thin orchestrator (Worker, Workflow, adapters, `http`, company list). Adapters expose one `fetchPage(cursor, http)` call; `http` owns the User-Agent, `Retry-After`, request budgets and raw R2 archiving. `web` starts run, purge and backfill through a cross-script Workflow binding (`script_name`, confirmed in Cloudflare's docs).
- **Web:** `app/` holds routes only, in `(public)`, `(app)` and `(admin)`; `features/<feature>/` holds components and `actions.ts`; `ui/` holds the primitives; `server/` holds auth and context. Every Server Function uses `defineAction` (actor, capability, fresh session, Zod input, result mapping), enforced by a custom ESLint rule; the facades check again.
- **AI:** `ai.generate({ task, schema, prompt, actor | "system" })` does rate limit → reserve → provider choice → structured call with one retry → settle; `ai.batch.submit/collect` for extraction. Prompts live with their feature.
- **CV:** import is a `core/cv` method returning a draft plus proposed skills for confirmation; export uses client-side `@react-pdf/renderer` templates in `web/features/cv/pdf`.
- **Conventions:** a hand-rolled `Result` for expected failures, throws for bugs; Zod at each boundary (inputs in a client-safe `@jobdash/core/schemas`, JSON validated in `core`, env per app); imports enforced by `exports` maps, `no-restricted-imports` and the `defineAction` rule; `server-only` only in `web`; messages in `web/messages/{en,it}.json` with a key-parity check, `core` returns codes only; root `scripts/` (including `db:bootstrap-owner`); kebab-case files, named exports, GLOSSARY names; one root CLAUDE.md plus a README per workspace.
- **Phase 0 checks added:** the cross-script Workflow binding in local dev with both Workers running; preview `web` bound to a separately named preview ingest Workflow; the `defineAction` lint rule on Next.js 16's `"use server"` files.
- **Follow-ups:** amends ADR 0009, and moves ADR 0020's scoring config to `core/scoring`. Updated [Decide the testing strategy](21-testing-strategy.md) with the seams it inherits; [Decide recruiter sandbox seeding and the guest account lifecycle](18-sandbox-seeding-and-guest-lifecycle.md) checked (see its note).

