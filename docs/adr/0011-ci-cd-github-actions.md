# 0011. All CI/CD in GitHub Actions

- Status: Accepted (pipeline amended by [0024](0024-testing-strategy.md))
- Date: 2026-12-23

## Context

Each deploy has to apply D1 migrations, deploy two Workers, then run end-to-end tests, in that order. Workers Builds can build per branch but can't sequence that in one visible pipeline. OpenNext builds aren't guaranteed on Windows. Source: [research 01 §1, §7](../planning/research/01-cloudflare-nextjs-platform.md).

## Decision

One pipeline in `.github/workflows` on Linux runners:

Amended by [0024](0024-testing-strategy.md), which holds the full gate list:

- **On pull request** (required checks, branch must be up to date): lint (incl. the `defineAction` and no-inline-snapshot rules), typecheck, `i18n:check`, Vitest (workerd, component, node projects), `skills:eval` dictionary ratchet, OpenNext build → **full Playwright suite, hermetic, on the built app** (EN + IT, axe, CSP) → apply preview migrations + `db:seed` → `wrangler deploy --env preview` for ingest → **`wrangler preview`** for web (Worker Preview, not Version URLs) → post the preview URL → Playwright **smoke suite** against the preview.
- **On merge to main:** no rerun of the suite → build → record a Time Travel bookmark ([0012](0012-expand-contract-migrations.md)) → apply production migrations → `wrangler deploy` for both Workers → read-only **production smoke**. A failed smoke fails the job; rollback is a manual `wrangler rollback`.
- **Manual workflows:** `test:ai-live`, the LLM-stage eval, `fixtures:record`.
- CI secrets: a **Cloudflare API token scoped to this account's Workers, D1 and R2**, and the **Access service token** (ID + secret) for preview smoke tests.

## Alternatives considered

- **Workers Builds.** Rejected: can't sequence migrate → deploy two Workers → e2e.

## Consequences

- The pipeline is visible to recruiters reading the repo.
- Playwright in CI gets past Cloudflare Access on preview with a service token whose headers are scoped to the preview origin ([0024](0024-testing-strategy.md)).
