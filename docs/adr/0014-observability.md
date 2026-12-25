# 0014. Built-in logs, an ingest_run table, privacy-safe Gateway logs

- Status: Accepted (amended by [0027](0027-ai-feature-catalogue-and-guardrails.md): user AI calls log metadata only via `cf-aig-collect-log-payload: false`, `collectLog: false` as fallback; no Logpush)
- Date: 2026-12-23

## Context

Sync health needs to be visible, and AI Gateway logs store prompts, which here contain CV content. Source: [research 04 §6](../planning/research/04-ai-and-documents-on-workers.md).

## Decision

- **Workers Logs** (built-in) for both Workers.
- Each ingestion run writes an **`ingest_run`** row with per-source counts (fetched, new, updated, closed, errors), shown in-app.
- **AI Gateway logging** on, with **short retention** and **`collectLog: false`** for every call that carries CV content.
  - *Amended by [0027](0027-ai-feature-catalogue-and-guardrails.md):* user AI calls send `cf-aig-collect-log-payload: false` (metadata kept, bodies dropped) instead; `collectLog: false` is the fallback if the header can't be sent. System tasks over public postings keep full logs. No Logpush job, ever.
- **No third-party error tracker** (Sentry etc.) for now.

## Alternatives considered

- **Sentry.** Deferred: another vendor and another place personal data could leak.

## Consequences

- Preview Version URL logs don't appear in Workers Logs or `wrangler tail`; debug previews through the in-app views and Playwright traces.
