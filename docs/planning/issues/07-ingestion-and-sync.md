Type: grilling
Status: resolved
Assignee: claude (session 2026-12-23)
Blocked by: 02, 06
Map: ../map.md

# Decide job sources and the daily ingestion/sync design

## Question

Which sources make the starter set, and how does the daily sync work: scheduling and fan-out, normalizing each source into one posting shape, cross-source dedup, detecting and soft-closing postings no longer open, retries/failure handling, attribution required by source terms, and data retention?

ADR: [adr/0016-daily-ingestion-sync-design.md](../../adr/0016-daily-ingestion-sync-design.md)

## Answer

Resolved 2026-12-23 in a grilling session (two rounds); every recommendation accepted. The full design is in ADR 0016. In brief:

- **Sources:** Himalayas, Jobicy, Remotive, RemoteOK and Jooble (Italy) in P1, one adapter module each. Adzuna waits for written permission. The owner wants more sources where they are legitimate, so these new tickets follow it up: [Research: additional official job sources beyond the starter set](11-research-additional-sources.md), [Ask Adzuna for written permission](13-adzuna-permission.md) and [Decide additional job sources beyond the starter set](12-decide-additional-sources.md).
- **Scope:** a tech and adjacent category allowlist (config), mapped per source.
- **Run:** daily at 03:17 UTC, plus a manual trigger. Sources run isolated and in parallel, one step per page, 3 retries each, statuses ok/degraded/failed. Raw responses go to R2 for 14 days.
- **Himalayas** is fetched incrementally (high-water mark plus ~2k 410 checks a day). **Jooble** runs ~14 fixed IT/EN queries over "Italia", ≤3 pages each, with a budget stop at 90 requests a day.
- **Normalization:** Zod per adapter; invalid items are skipped and counted, and more than 20% invalid marks the source degraded. HTML is sanitized. `work_mode` + `eligible_countries` drive the Remote / Italy / Global filters.
- **Dedup:** linked, not merged. A deterministic fingerprint (company + title + location bucket, 30 days) groups records; the richest record is shown, with every source credited.
- **Closing:** explicit signals; absence from 2 `ok` runs (7 for Jooble), never counting degraded or failed runs; a 60-day safety net. Records reopen if they reappear.
- **Display:** closed jobs are hidden from search and kept only for insights, except jobs linked to your own applications. Each card credits its source with a link (RemoteOK dofollow), Apply uses the source URL, and the app sends `noindex` with no feeds or schema.
- **Retention:** descriptions are removed 90 days after closing and metadata is kept indefinitely. `ingest_run` is kept 1 year.
- **Skills handoff:** `content_hash`, then `skills_status = pending`, processed by a later Workflow step. Ingest makes no AI calls.
- **Health:** an owner admin page shows the last 14 runs, and users see a stale-data notice after 48 h. Requests use a generic User-Agent. Testing uses fixtures and pure functions.
