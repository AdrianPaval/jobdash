Type: grilling
Status: resolved
Assignee: claude (session 2026-12-23, market insights catalogue)
Blocked by: 22
Map: ../map.md

# Decide the market insights catalogue and aggregation

## Question

Which market insights does the app show in P2, how are they computed each day, and how are they stored in ADR 0018's long-format `market_stat`?

The answer should cover:
- **The catalogue:** which metrics, each with a definition, unit, dimensions and window. Candidates: demand per role over time, top skills and their trend, remote share, Italy vs global, salary ranges where the data allows, time-to-close, new vs closed per day, skill co-occurrence. It **must include** ADR 0020's `skill_demand`, `skill_required_share` and `pool_size` per role × skill × scope over a rolling 90 days, which market-fit reads.
- **Dimensions and windows:** role family, seniority, skill, scope (Remote, Italy, Global, all three), and which combinations are actually stored. Rolling windows vs daily snapshots vs weekly buckets. How long each is kept.
- **Trust rules:** minimum sample sizes and how sparse cells are suppressed or flagged (ADR 0020's ≥30 jobs is one precedent); how closed postings count (internal statistics only, per research 02 and research 22's terms findings); attribution; salary normalization and outliers; how `skills_status = pending` jobs are handled.
- **Cold start:** no history exists at launch and backfill is impossible. What the page shows in the first weeks, and whether day one gets a snapshot from current open jobs.
- **The aggregation step:** where it sits in the daily Workflow (after extraction, before housekeeping), full recompute vs incremental, staying within research 22's D1 cost and limits, idempotency on rerun, `metric_version` when a definition changes, and failure isolation from sync.
- **Access and copy:** everyone sees insights (ADR 0021). Are any metrics owner-only? Which EN/IT labels and explanations does each metric need ("How insights are computed" next to "How scoring works")?
- **Market-fit's place:** whether market-fit (ADR 0020) appears on the insights page, on the CV, or both, as far as it affects the catalogue.
- **Testing:** golden fixtures per metric over a `buildFixtureCatalog` scenario (ADR 0024), and the >100-row chunking test for the writer.

Output: a new ADR (finishing ADR 0018's `market_stat` skeleton), glossary terms, and any new Phase 0 checks.

### Inputs
- [Research: data, terms, D1 limits and charting for market insights](22-research-market-insights-data.md) (blocking).
- [ADR 0018](../../adr/0018-core-data-model.md) (`market_stat` skeleton, salary columns), [ADR 0020](../../adr/0020-relevancy-and-market-fit-scoring.md) (required metrics, 90-day target-role pool), [ADR 0016](../../adr/0016-daily-ingestion-sync-design.md) (close detection, retention, closed jobs feed insights only), [ADR 0017](../../adr/0017-skill-extraction-and-normalization.md) (skill categories, extraction timing), [ADR 0022](../../adr/0022-module-boundaries-and-folder-layout.md) (`core/insights`, `core/ingest` aggregation), [ADR 0024](../../adr/0024-testing-strategy.md) (fixtures, tiers).

### Raised by research 22 (decide here)
From [Research: data, terms, D1 limits and charting for market insights](22-research-market-insights-data.md):
- **Storage, not reads, binds `market_stat`.** Every role × skill × scope is ~467k rows/day (~14 GB/year, past D1's 10 GB). A top-K cap (e.g. top 50 skills per role × scope; ADR 0020 needs top 30) or a minimum sample, plus downsampling old daily rows, is needed. Reads are cheap: a full `INSERT … SELECT` recompute per metric × scope reads <1% of the monthly quota.
- **ADR 0020's 90-day pool counts closed jobs**, and Himalayas' terms ("remove jobs once they expire", no bulk republishing) make its closed rows contentious: exclude them, freeze snapshots while open, or ask Himalayas.
- **"Italy" salary mixes two markets:** Italy-based (EUR, ATS boards, D.Lgs. 96/2026 pushing salaries into adverts) vs remote-open-to-Italy (mostly USD). Two bands, or Italy-based only. Ashby/WWR salaries need an EN/IT description parser.
- **Source dates are unreliable** (last-updated `pubDate`s, mechanical expiries): trends should use our `first_seen_at` after a warm-up; time-to-close only from employer-caused closes (ATS absence, Himalayas 410, Jobicy `closed`).
- **Demand inflation:** ADR 0016's fingerprint includes location, so multi-city requisitions count once per city.
- **"Italy on-site" reflects the hand-picked ATS company list** (two companies are ~2/3 of it); no source gives company size or industry.

## Answer

Resolved 2026-12-23 by grilling with the owner, who accepted every recommendation in two rounds (20 questions). Full record: [ADR 0025](../../adr/0025-market-insights-catalogue-and-aggregation.md). It amends [ADR 0016](../../adr/0016-daily-ingestion-sync-design.md), [ADR 0018](../../adr/0018-core-data-model.md) and [ADR 0020](../../adr/0020-relevancy-and-market-fit-scoring.md), and extends [ADR 0024](../../adr/0024-testing-strategy.md). The new terms are in [GLOSSARY.md](../../../GLOSSARY.md) under Insights.

- **The page is role-first:** one role, which defaults to the active CV's target role, and one scope, which defaults to the Remote/Italy toggles. "All tech roles" is stored as `role_id = 0`. Seniority is a breakdown, not a slice.
- **The counting unit is the requisition:** `job.requisition_key` = company + title, without location. Every insight counts distinct requisitions, so a multi-city job counts once. This amends ADR 0020's pool.
- **Catalogue:**
  - ADR 0020's `pool_size`, `skill_demand` and `skill_required_share` (top 50 skills per role × scope);
  - `new_jobs` and `open_jobs` (daily);
  - `salary_p25/p50/p75` per salary market;
  - `salary_disclosed_share`, `seniority_share`, `time_to_close_p50`, and `source_share` (the honesty footnote).

  Top roles, remote share, Italy vs Global and skill trends are derived at read time. Closed-per-day, co-occurrence (sent to the fog) and company size or industry are out.
- **Which jobs count:**
  - `pending` jobs are left out of skill metrics and the pool, and required share uses `done` jobs only;
  - backlog postings (a source's first successful run) are left out of `new_jobs` and time-to-close;
  - time-to-close counts employer closes only: Himalayas 410, Jobicy `closed` before expiry, absence from a full ATS board.
- **Salary:** two markets, `italy_based` and `remote_italy`, and no Global band. Inputs are structured fields plus a versioned EN/IT description parser run in normalization (`salary_origin`). No predicted salaries, and RemoteOK is excluded. The per-requisition midpoint in EUR is used, and values outside €8k–€400k are dropped. The output is p25/p50/p75 with "salaries quoted: n".
- **Storage:**
  - `market_stat` gets PK `(metric, scope, role_id, day, skill_id, bucket)`, plus `value`, `sample_size` and `version`, with text codes, `WITHOUT ROWID` if D1 allows;
  - a `market_day` table records each completed day, its degraded sources and its metric versions;
  - daily rows are kept for 90 days, then one per week, forever. That is about 1M rows a year.
- **Trust:**
  - the writer stores everything within the top-K;
  - the reader applies one shared threshold config: pool ≥ 30, ≥ 30 salaries, ≥ 30 closes, ≥ 10 `done` requisitions for required share;
  - below a threshold the reader returns `insufficient` with n, and trend points become gaps;
  - outage days are flagged from `market_day`, and a source line sits under the charts.
- **Himalayas:**
  - bounded retention through an adapter `closedRetentionDays` (Himalayas 100 days from first seen, others unlimited); pruning works like purge-source and stats survive;
  - a new task, [Ask Himalayas about keeping closed postings for statistics](25-himalayas-closed-postings-permission.md), blocks nothing.
- **Aggregation:**
  - `aggregate(day)` computes everything as of day D;
  - it is an isolated step after the dictionary step and before the LLM batch: sync → dictionary → aggregate → LLM batch → housekeeping;
  - each metric × scope is one `db.batch([DELETE day, INSERT … SELECT])`, so a rerun is idempotent;
  - it is a full recompute every day, with catch-up of up to 7 missing days;
  - a version bump recomputes 90 days;
  - a failure marks the run `partial` and never touches source status.
- **Cold start:** day one writes a full snapshot, labelled "since <launch date>". Trends appear after 30 days, and "Δ vs 90 days ago" after 90. Preview and `db:seed` backfill a year over the fixture catalog.
- **Access and copy:**
  - every role sees every metric;
  - market-fit appears both on the CV page and on the insights page (✓/✗ on top skills plus a headline when the role is the CV's target);
  - the About page gains "How insights are computed";
  - the EN/IT labels per metric are in the ADR.
- **Tests:**
  - golden fixtures per metric at the workerd tier, with ADR 0025's worked example as one of them;
  - the >100-row `INSERT … SELECT` rerun test;
  - salary parser fixtures;
  - the fixture catalog gains a year of history;
  - `pnpm bench:insights` replaces research 22's first Phase 0 check.
- **Phase 0 checks added:** `pnpm bench:insights` on remote D1 (per-batch duration vs 30 s, rows read and written); `WITHOUT ROWID` and window functions for top-K and percentiles, with fallbacks to a rowid table, a correlated `LIMIT` and percentiles in TypeScript.

