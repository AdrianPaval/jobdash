# 0003. D1 + Drizzle, in the EU, with Time Travel as the only backup

- Status: Accepted
- Date: 2026-12-23

## Context

The app needs a relational store for postings, skills, users, CVs and applications. D1 on Paid allows 10 GB per database and 1,000 queries per invocation; each statement binds at most 100 parameters; `db.batch()` counts as one query and is the only atomic grouping (no `db.transaction()` through Drizzle). Time Travel point-in-time restore covers 30 days at no cost. Users are in Italy and the data includes CVs. Sources: [research 01 §3](../planning/research/01-cloudflare-nextjs-platform.md), [research 03 §2](../planning/research/03-auth-on-workers.md).

## Decision

- **D1** as the only database, created with the **`weur` location hint** (preview and production).
- **Drizzle ORM**, exact-pinned versions. Migrations: `drizzle-kit generate` → `wrangler d1 migrations apply` (`migrations_dir`/`migrations_pattern` set to Drizzle's layout).
- Bulk writes are chunked to stay under 100 bound parameters per statement and grouped in `db.batch()`.
- Insights use precomputed snapshot tables written by the daily ingestion, not heavy ad-hoc queries.
- **Backups: Time Travel only** (30 days). No extra export job.

## Alternatives considered

- **External Postgres (Neon/Supabase via Hyperdrive).** Rejected: real transactions and richer SQL, but a second vendor with free-tier caps, outside the $5 budget story.
- **Weekly `wrangler d1 export` to R2.** Rejected: job data can be re-ingested, user data is small, and a long-lived copy of personal data is itself a GDPR liability.

## Consequences

- Code that needs atomicity uses `db.batch()`; multi-step flows must tolerate partial failure.
- The privacy page states that data at rest is stored in the EU.
- A restore is destructive (overwrites in place) but returns an undo bookmark; see [0012](0012-expand-contract-migrations.md).
