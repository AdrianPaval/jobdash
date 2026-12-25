# 0004. Separate ingest Worker: daily Cron Trigger starts a Workflow

- Status: Accepted
- Date: 2026-12-23

## Context

Job postings are synced daily from several public APIs. A daily cron on Paid gets 15 min CPU and 15 min wall-clock. Workflows give durable `step.do` steps with automatic retries (10k steps per instance on Paid). Queues add parallel consumers, which a handful of sources doesn't need. Hosting a `scheduled` handler inside the OpenNext Worker is unverified and would mix concerns. Source: [research 01 §4](../planning/research/01-cloudflare-nextjs-platform.md).

## Decision

- A **separate `ingest` Worker** with a daily **Cron Trigger (UTC)** that starts one **Workflow** instance.
- One `step.do` per source (or per page of a source), each writing to the same D1 database through the shared `db` package ([0009](0009-monorepo-pnpm-workspaces.md)).
- **No Queues** until fan-out actually needs parallel consumers.

## Alternatives considered

- **Cron handler inside the Next.js Worker.** Rejected: unverified on OpenNext, and it couples ingestion deploys and failures to the web app.
- **Cron → Queues.** Rejected for now: more moving parts with no benefit at this scale.

## Consequences

- Ingestion has its own deploy, logs and tests.
- Per-source detail (normalization, dedup, close detection, retries) is decided in [Decide job sources and the daily ingestion/sync design](../planning/issues/07-ingestion-and-sync.md).
