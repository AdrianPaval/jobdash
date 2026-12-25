Type: grilling
Status: resolved
Blocked by: 01, 03, 04
Map: ../map.md

# Decide the platform architecture

## Question

Given the platform, auth and AI research, which stack do we lock in (adapter, database + ORM, background jobs mechanism, file storage, auth library, AI abstraction, i18n library, Free vs Paid plan), and how are environments (local, preview, production) set up? Output: ADR(s) for each choice.

ADRs: [adr/README.md](../../adr/README.md) (0001–0015)

## Answer

Resolved 2026-12-23 in a grilling session; every recommendation accepted. One ADR per choice:

- **Stack:** Workers Paid from day one; OpenNext on Next.js 16 with no proxy and no ISR; D1 + Drizzle (EU `weur`, Time Travel as the only backup); separate `ingest` Worker, daily Cron → Workflow, no Queues; private EU R2 for uploaded CVs, PDFs exported client-side; Better Auth on D1; AI SDK via AI Gateway with BYOK and a three-layer spend cap plus per-user rate limits; cookie-based next-intl with no locale URLs; static security headers/CSP via `next.config` (`unsafe-inline` stated openly).
- **Environments:** one pnpm-workspaces repo (`web`, `ingest`, shared `db`). Local runs on Miniflare with source fixtures and a mocked AI model. Preview has one shared seeded D1/R2, manual-only ingest, Cloudflare Access (owner only) and real AI on a ~$2-capped gateway. Production gets a custom domain.
- **Delivery:** all CI/CD in GitHub Actions (checks → migrations → deploy both Workers → Playwright); expand → contract migrations with a Time Travel bookmark logged before production migrations; secrets per Worker per environment with a committed `.dev.vars.example`; Workers Logs + `ingest_run` table + Gateway logs with short retention and no CV content; no Sentry.
- **Phase 0 walking skeleton** before P1: one deployed end-to-end skeleton that verifies every unverified item (AI SDK v7 on workerd, scrypt CPU time, invite cookie in the OAuth DB hook, cascade deletes, native scrypt in the bundle, mammoth on workerd). ADRs 0006 and 0007 are "Accepted, pending verification in Phase 0".
