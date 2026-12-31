# Architecture Decision Records

Short MADR-style records: context, decision, alternatives considered, consequences. One decision per file, numbered in order. They moved here from the planning folder on 2026-12-25.

Status values: **Accepted**, **Accepted, pending verification in later build tickets** (an unverified fact could overturn it; the record names the [build ticket](https://github.com/AdrianPaval/jobdash/milestones) that checks it first), **Superseded by NNNN**.

0001–0015 decided in [Decide the platform architecture](../planning/issues/06-platform-architecture.md); 0016 in [Decide job sources and the daily ingestion/sync design](../planning/issues/07-ingestion-and-sync.md); 0017 in [Decide the skill extraction and normalization approach](../planning/issues/08-skill-normalization.md); 0018 in [Decide the core domain model and glossary](../planning/issues/09-domain-model.md); 0019 in [Decide additional job sources beyond the starter set](../planning/issues/12-decide-additional-sources.md); 0020 in [Decide relevancy and market-fit scoring](../planning/issues/14-relevancy-and-market-fit-scoring.md); 0021 in [Decide roles, capabilities and the invite lifecycle](../planning/issues/17-roles-and-invites.md); 0022 in [Decide module boundaries and folder layout](../planning/issues/19-module-boundaries.md); 0023 in [Decide recruiter sandbox seeding and the guest account lifecycle](../planning/issues/18-sandbox-seeding-and-guest-lifecycle.md); 0024 in [Decide the testing strategy](../planning/issues/21-testing-strategy.md); 0025 in [Decide the market insights catalogue and aggregation](../planning/issues/23-market-insights-catalogue.md); 0026 in [Decide the CV content schema, cloning and the active CV](../planning/issues/26-cv-content-schema-and-active-cv.md), 2026-12-23; 0027 in [Decide the AI feature catalogue and its guardrails](../planning/issues/29-ai-feature-catalogue-and-guardrails.md); 0028 in [Decide the CV import pipeline](../planning/issues/30-cv-import-pipeline.md); 0029 in [Decide the application tracker](../planning/issues/32-application-tracker.md), 2026-12-24.

| # | Decision | Status |
|---|---|---|
| [0001](0001-cloudflare-workers-paid-plan.md) | Run on Cloudflare Workers Paid ($5/mo) from day one | Accepted |
| [0002](0002-opennext-adapter-no-proxy-no-isr.md) | OpenNext on Next.js 16, no proxy, no ISR | Accepted |
| [0003](0003-d1-and-drizzle.md) | D1 + Drizzle, EU jurisdiction, Time Travel as the only backup | Accepted |
| [0004](0004-ingest-worker-cron-workflow.md) | Separate ingest Worker: daily Cron → Workflow | Accepted |
| [0005](0005-private-r2-for-cv-files.md) | Private EU R2 bucket for uploaded CVs; PDFs exported client-side | Accepted |
| [0006](0006-better-auth.md) | Better Auth on D1 | Accepted (verified 2026-12-26) |
| [0007](0007-ai-sdk-gateway-byok-spend-cap.md) | AI SDK via AI Gateway, BYOK, three-layer spend cap | Accepted, pending verification in later build tickets (extended by 0027: tiers, `store: false`, no Gateway cache, eval gateway) |
| [0008](0008-cookie-based-next-intl.md) | next-intl with a locale cookie, no locale URLs | Accepted |
| [0009](0009-monorepo-pnpm-workspaces.md) | One repo, pnpm workspaces: web, ingest, shared db | Accepted (amended by 0022: adds `core`) |
| [0010](0010-environments.md) | Three environments: local, preview, production | Accepted (amended by 0024: Worker Previews, seed) |
| [0011](0011-ci-cd-github-actions.md) | All CI/CD in GitHub Actions | Accepted (amended by 0024: gates) |
| [0012](0012-expand-contract-migrations.md) | Expand → contract migrations with a pre-migration restore point | Accepted |
| [0013](0013-secrets-per-worker-per-env.md) | Secrets per Worker per environment | Accepted |
| [0014](0014-observability.md) | Built-in logs, ingest_run table, privacy-safe Gateway logs | Accepted (amended by 0027: metadata-only Gateway logs for user AI calls) |
| [0015](0015-static-security-headers.md) | Static security headers and CSP via next.config | Accepted |
| [0016](0016-daily-ingestion-sync-design.md) | Daily ingestion: source adapters, linked dedup, guarded close detection | Accepted (amended by 0025: closed retention, step order, backlog; 2026-12-25: fictional fixture text) |
| [0017](0017-skill-extraction-and-normalization.md) | Skills: curated taxonomy, dictionary + batch LLM extraction, one EN/IT alias table | Accepted, pending verification in later build tickets (2026-12-25: rewritten eval set) |
| [0018](0018-core-data-model.md) | Core data model: postings grouped into jobs, curated skills and roles, user-owned data behind one access layer | Accepted (amended by 0025: `market_stat` finished; by 0026: CV tables finished, `user_pref`, `invite.lang`; by 0029: `application` finished, `application_event`) |
| [0019](0019-additional-job-sources.md) | Additional sources: WWR RSS, iProgrammatori.it and ATS boards in P1; more ATSs, 4dayweek and Adzuna only once permitted; purge by source | Accepted (2026-12-25: gated adapters outside the phases) |
| [0020](0020-relevancy-and-market-fit-scoring.md) | Scoring: weighted skill coverage for job match and market-fit, computed live from precomputed weights | Accepted (verified 2026-12-26; amended by 0025: requisition pool; by 0026: no free-text target title, `CvProfile` input) |
| [0021](0021-roles-capabilities-and-invites.md) | Roles, capabilities and invites: owner/member/guest, a data-level capability check, single-use expiring invites | Accepted (verified 2026-12-26) |
| [0022](0022-module-boundaries-and-folder-layout.md) | Module boundaries: feature modules in a shared `core`, one scoped data-access entry, thin apps | Accepted (verified 2026-12-26; amended by 0028: `defineRoute` for CV import) |
| [0023](0023-recruiter-sandbox-and-guest-lifetime.md) | Recruiter sandbox: a seeded demo persona for guests, deleted after 30 days of inactivity | Accepted (mechanism verified 2026-12-26; amended by 0029: seeded applications; 2026-12-25: demo CV editable from P1) |
| [0024](0024-testing-strategy.md) | Testing: three tiers at the core seams, one fixture catalog, hermetic journeys, Workers Previews | Accepted (verified 2026-12-26; 2026-12-25: P1 CV journeys, fictional fixture text) |
| [0025](0025-market-insights-catalogue-and-aggregation.md) | Market insights: a role-first catalogue counted in requisitions, an as-of daily aggregation, capped long-format storage | Accepted, pending verification in later build tickets (amended by the market insights page prototype: `remote_italy_ok` scope, `skill_share`, weekly `new_jobs` sums, page copy) |
| [0026](0026-cv-content-schema-cloning-and-active-cv.md) | CVs: a plain-text, versioned content schema, skills only in `cv_skill`, full-copy clones, and the active CV in `user_pref` | Accepted, pending verification in later build tickets (extended by 0027: AI columns in `user_pref`, `ai_result` cascade; amended by 0028: import originals, limits, `other` language; 2026-12-25: CV form in P1, market-fit card in P2) |
| [0027](0027-ai-feature-catalogue-and-guardrails.md) | AI features: six user-started features, item-level proposals checked against the source, no trace beyond the providers' own retention | Accepted, pending verification in later build tickets (amended by 0028: import limits, retries, unclear calls; and by [Prototype the AI features UI](../planning/issues/31-prototype-ai-features-ui.md): receipts instead of an undo toast, saved suggestions survive CV edits) |
| [0028](0028-cv-import-pipeline.md) | CV import: extract and redact locally, one AI call while the user waits, originals kept only as long as they're needed | Accepted, pending verification in later build tickets (amended by [Prototype the AI features UI](../planning/issues/31-prototype-ai-features-ui.md): a waiting import and its copy; 2026-12-25: owner-only until its accuracy targets are met) |
| [0029](0029-application-tracker.md) | Application tracker: six states with a dated history, one snapshot per sent application, notes and one next step | Accepted, pending verification in later build tickets (amended by [Prototype the Applications page](../planning/issues/33-prototype-applications-page.md): one `editHistory` call, what Undo covers, a saved job's page) |

## Module map

From [0022](0022-module-boundaries-and-folder-layout.md). Arrows point the way imports may go; nothing points back.

```mermaid
flowchart LR
  web["apps/web<br/>routes · features/*/components + actions (defineAction) · import routes (defineRoute) · server/auth"]
  ingest["apps/ingest<br/>worker · workflow · adapters/* · http"]
  core["packages/core<br/>createCore(deps) → as(actor) · system()<br/>access · invites · jobs · skills · scoring · cv<br/>applications · insights · ai · ingest"]
  db["packages/db<br/>schema · migrations · client · batch/FTS helpers · enums · seed"]
  web --> core
  ingest --> core
  core --> db
  web -. "Workflow binding (run · purge · backfill)" .-> ingest
```

| Workspace | Owns | Interface others use |
|---|---|---|
| `apps/web` | routes, UI, Server Functions, Better Auth instance, i18n messages, client-side PDF export | none (deployable) |
| `apps/ingest` | Worker entry, the Workflow, source adapters, the `http` helper, the ATS company list | its Workflow, started by `web` |
| `packages/core` | every business rule and its queries, in feature modules; the capability map; the AI ledger. Each user-owned table has one owner module (0026: `cv` owns `cv`, `cv_skill`, `cv_snapshot`, `cv_import`; `account` owns `user_pref`; 0029: `applications` owns `application`, `application_event`; 0027: `ai` owns `ai_result` and the shared AI guardrails `Proposal`, `buildInput` contract, `checkGrounding`, redaction, language check; 0028: `cv/import` holds file checks, PDF/DOCX extraction and the import prompt) | `createCore(deps)`, `@jobdash/core/schemas` (client-safe), `@jobdash/core/testing` |
| `packages/db` | Drizzle schema, migrations, D1 client, chunk/`batch()` and FTS helpers, enums, taxonomy seed | `./client`, `./schema`, `./migrations` (apps may use only `./client`) |

