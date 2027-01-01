# 0025. Market insights: a role-first catalogue counted in requisitions, an as-of daily aggregation, capped long-format storage

- Status: Accepted, D1 verified 2026-12-31 (see Verified below), the rest pending verification in later build tickets (amended by [Prototype the market insights page](../planning/issues/24-prototype-market-insights-page.md): a fourth count scope, `skill_share`, weekly sums for `new_jobs`, page copy; the shared scope setting's storage settled by [0026](0026-cv-content-schema-cloning-and-active-cv.md))
- Date: 2026-12-23

## Context

[0018](0018-core-data-model.md) left `market_stat` as a skeleton: long format, `(day, metric, scope, role_id, skill_id)`, `value`, `sample_size`. [0020](0020-relevancy-and-market-fit-scoring.md) requires three metrics from it, `pool_size`, `skill_demand` and `skill_required_share`, per role × skill × scope over a rolling 90 days, and market-fit reads them. [0021](0021-roles-capabilities-and-invites.md) shows insights to every role. [0022](0022-module-boundaries-and-folder-layout.md) puts the reads in `core/insights` and the aggregation in `core/ingest`, as a step of the daily Workflow.

[Research 22](../planning/research/22-market-insights-data.md) found:
- **Storage, not reads, is the binding D1 cost.** Every role × skill × scope pair is about 467k rows a day (about 14 GB a year, past D1's 10 GB per database). A full `INSERT … SELECT` recompute reads under 1% of the monthly quota, and each query takes 3–5 s locally against D1's 30 s limit.
- **Source dates are unreliable.** `pubDate` is last-updated on Himalayas and Ashby, renewal-stable on WWR, and expiries are mechanical (pub + 30 or 60 days). So `first_seen_at` is the only honest time axis, and time-to-close is meaningful only for closes the employer caused.
- **ADR 0016's fingerprint includes location**, so a multi-city requisition counts once per city.
- **"Italy" salary mixes two markets:** Italy-based (EUR, rising since D.Lgs. 96/2026, often only in description text) and remote-open-to-Italy (mostly USD).
- **Himalayas' terms** ("remove jobs once they expire") make keeping its closed postings for the 90-day pool a matter of interpretation.
- **No source gives company size or industry.** "Italy on-site" reflects the hand-picked ATS company list.

Decided in [Decide the market insights catalogue and aggregation](../planning/issues/23-market-insights-catalogue.md). The page itself is [Prototype the market insights page](../planning/issues/24-prototype-market-insights-page.md).

## Decision

### The page is role-first
- The page is organised around **one role and one scope**. The role defaults to the active CV's target role, and the scope to the user's Remote/Italy toggles. Every panel describes that role's market.
- **"All tech roles"** is a real stored aggregate with `role_id = 0`. It gives the overview: top roles by demand and top skills overall.
- Seniority is a breakdown, never a slice: skills and salaries are not split by seniority in P2.

### The counting unit is the requisition
- **`job.requisition_key`** = normalized company (`company.name_key`) + normalized title. It is the fingerprint without the location bucket, set at sync.
- **Every insight counts `COUNT(DISTINCT requisition_key)`**, so one requisition posted in five cities counts once. A requisition belongs to a scope if any of its jobs does. A skill counts once per requisition, at its highest importance across the requisition's jobs.
- Search, match and applications are unchanged: users still see one job per city.

### Catalogue

"90 days" means jobs (requisitions) first seen in the 90 days up to and including day D, open or closed. Scope values for counts and skills are `remote`, `italy`, `global` and **`remote_italy_ok`**, one for each state of Search's Remote and Italy toggles ([0016](0016-daily-ingestion-sync-design.md)):
- **`remote_italy_ok`** is both toggles on: a remote job that is also Italy-eligible. Added by [Prototype the market insights page](../planning/issues/24-prototype-market-insights-page.md), because the page reuses Search's toggles and this is the owner's main scope.
- It is not the salary market `remote_italy`, which leaves out jobs located in Italy.

Salary uses two salary markets instead (below).

| Metric (`metric`) | Grain | Value | `sample_size` | Window |
|---|---|---|---|---|
| `pool_size` | role × scope | requisitions past `pending` | same | 90 days |
| `skill_demand` | role × skill × scope, top 50 | Σ importance weight (required 2, else 1) ÷ `pool_size` × category factor ([0020](0020-relevancy-and-market-fit-scoring.md)) | `pool_size` | 90 days |
| `skill_share` | role × skill × scope, same top 50 | share of pool requisitions that mention the skill (the "asked in" bar) | `pool_size` | 90 days |
| `skill_required_share` | role × skill × scope, same top 50 | share of the `done` requisitions with the skill that require it | `done` requisitions with the skill | 90 days |
| `new_jobs` | role × scope | requisitions first seen on day D, excluding backlog, and those that had a job in the 90 days before (2027-01-01); on a downsampled Monday row (`bucket = 'week'`), the ISO week's sum | same | day D (or the week) |
| `open_jobs` | role × scope | requisitions open at the end of day D | same | day D |
| `salary_p25`, `salary_p50`, `salary_p75` | role × salary market | annual EUR percentile of per-requisition salaries | salaries quoted | 90 days |
| `salary_disclosed_share` | role × salary market (amended 2027-01-01, was scope) | share of requisitions quoting a salary that counts | requisitions in the market, all statuses | 90 days |
| `seniority_share` | role × scope × seniority (`bucket`) | share of requisitions at that level, `unknown` included | requisitions in the pool | 90 days |
| `time_to_close_p50` | role × scope | median days from `first_seen_at` to an employer close | employer closes | closes in the 90 days |
| `source_share` | scope × source (`bucket`), role 0 only | share of pool requisitions with a posting from that source (shares can sum past 1) | requisitions in the pool | 90 days |

**Derived at read time, not stored:**
- top roles by demand (`pool_size` across roles);
- remote share and Italy vs Global (`pool_size` across scopes);
- skill trend and "Δ vs 90 days ago" (the series of `skill_share` values: the share the table shows, so "+3 pts" is about the number beside it; amended 2027-01-01, was `skill_demand`).

**Not in P2:**
- closed per day: most closes are expiries, not hires;
- skill co-occurrence: out of scope for v1 (2026-12-25), because role × skill × skill is the storage problem again;
- company size and industry: no source provides them.

### Which jobs count
- **`skills_status`:** `pending` jobs are left out of every skill metric and out of `pool_size`. `skill_required_share` uses `done` jobs only, because dictionary-only importance is always `unspecified`. `new_jobs`, `open_jobs` and `salary_disclosed_share` count jobs in every status.
- **Backlog:** a posting created during its source's **first successful run** is `posting.is_backlog = 1` (Himalayas' 30-day backfill included). A job is backlog when its earliest posting is. Backlog jobs are left out of `new_jobs` and `time_to_close_p50`, because they have no true start date. This applies to every source added later, so a new ATS board doesn't spike the trend.
- **Employer close:** a close counts for time-to-close when it is:
  - `close_reason = gone_410` (Himalayas);
  - `status_closed` **before** `expires_at` (Jobicy's `closed` mixes filled and expired, and the expiry date separates them);
  - `absent` from a full ATS board.

  RemoteOK, Remotive, Jooble, WWR and iProgrammatori.it closes never count. Expiry, staleness and window closes measure listing packages, not hiring.

### Salary
- **Two salary markets** go in the `scope` column, for the salary metrics only:
  - **`italy_based`**: a requisition with a posting located in Italy, in any work mode;
  - **`remote_italy`**: remote, open to Italy, and not located in Italy.

  There is no Global salary band: US employers dominate it, and it would mislead an Italy-based reader.
- **Inputs:**
  - Structured salary fields are used, plus a new **EN/IT description salary parser**. It is a pure, versioned function (`salary_parser_version`) run during normalization, **before the representative posting is chosen**, because a posting with a salary wins that choice. It writes `posting.salary_*` with `salary_origin` (field | text). A version bump reparses open postings. It is tested on texts that we wrote ourselves, never on real ones.
    - **Built 2027-01-01** ([#22](https://github.com/AdrianPaval/jobdash/issues/22)), in `core/ingest/salary`. A field comes before the text. Of several salaries in a text, the first counts. Net pay, bonuses, on-target earnings, budgets, funding and weekly pay aren't read.
    - The reading again is a step at the start of the run, before the sources, so that a posting which only changed in this way doesn't count as updated. It covers closed postings that still have their text.
  - Predicted salaries are never used ([0019](0019-additional-job-sources.md)).
  - **RemoteOK salaries are excluded** from insights, because the API has no currency or period field. They still display on the job.
- **Per requisition:** the midpoint of `salary_annual_eur_min/max`, or the single value when only one is given, from the representative posting. A requisition in several cities has the average of those that are open to Italy (2027-01-01). Values outside **€8k–€400k a year** are dropped as outliers.
- **Output:** p25, p50 and p75 in EUR, with n = salaries quoted. The FX/hours config is in code ([0018](0018-core-data-model.md)).

### Storage

```
market_stat                         -- WITHOUT ROWID
  metric       TEXT    -- catalogue code above
  scope        TEXT    -- remote | italy | global | remote_italy_ok | italy_based | remote_italy
  role_id      INT     NOT NULL DEFAULT 0   -- 0 = all tech roles
  day          TEXT    -- YYYY-MM-DD, the run's UTC date (or the as-of day)
  skill_id     INT     NOT NULL DEFAULT 0
  bucket       TEXT    NOT NULL DEFAULT ''  -- seniority value or source key
  value        REAL
  sample_size  INT
  version      INT     -- the metric's definition version
  PRIMARY KEY (metric, scope, role_id, day, skill_id, bucket)

market_day
  day               TEXT PRIMARY KEY
  completed_at      INT      -- epoch ms; null while being written
  degraded_sources  TEXT     -- JSON: source keys degraded or failed that day
  metric_versions   TEXT     -- JSON: { metric: version } used that day
```

- **The PK order serves the hot reads:**
  - the top skills for a role and scope on the latest day;
  - one skill's trend across days;
  - the aggregator's per-metric × scope `DELETE` for one day.
- **Text codes** for metric and scope keep the table readable. With the cap and downsampling it held about 1M rows a year (about 80 MB at rowid layout). The fourth scope and `skill_share` bring it to roughly 1.6–1.8M rows (about 140 MB), so integer codes still aren't worth it.
- **Top-K:** skill rows are kept only for the **top 50 skills by `skill_demand`** per role × scope. Market-fit needs 30. They are picked with `ROW_NUMBER() OVER (PARTITION BY role_id ORDER BY value DESC)` if [#19](https://github.com/AdrianPaval/jobdash/issues/19) confirms window functions, otherwise with a correlated `LIMIT 50`.
- **Downsampling:** daily rows are kept for 90 days. After that, only the Monday of each ISO week is kept, forever. A weekly step in the same Workflow does this.
  - Rolling-window and stock metrics (`pool_size`, the skill metrics, `open_jobs`) keep the Monday's own value.
  - The flow metric **`new_jobs`** cannot, because one Monday's count is not the week's. Before the week's daily rows are dropped, the step writes the **ISO week's sum** onto the Monday row with `bucket = 'week'`. The page's weekly columns read those rows, plus the sum of daily rows for recent weeks.
  - **Built 2027-01-01** ([#21](https://github.com/AdrianPaval/jobdash/issues/21)), in `core/ingest/roll-up.ts`: a week goes once the day of 90 days ago is past it, in one batch for each week. `market_day` keeps every day, because a week's outage and its missing days are read from there.
- **Readers** take "as of" from the latest `market_day` with `completed_at` set, so a half-written day is never shown.

### Trust rules
- **The writer stores every row** within the top-K. **The reader applies thresholds**, from one config in `core/scoring` shared with market-fit:

  | Applies to | Minimum |
  |---|---|
  | shares, `seniority_share`, `source_share`, market-fit | `pool_size` ≥ 30 |
  | salary percentiles | ≥ 30 salaries quoted |
  | `time_to_close_p50` | ≥ 30 employer closes |
  | `skill_required_share` | ≥ 10 `done` requisitions with the skill |

- Below a threshold, `core/insights` returns `{ status: 'insufficient', n }` and the page shows "n = 12, too few to show". The value never leaves `core`. Trend points below a threshold are gaps, never interpolated.
- **A week of a trend** (2027-01-01) is a gap when its Monday's `pool_size` is below 30, when one of its days was never worked out, or, for a skill, when it was outside the top 50. Only whole weeks are drawn: half a week would look like a fall. The Δ isn't given across a change of the metric's version.
- **Outage days:** the sources that were `degraded` or `failed` on a day are recorded in `market_day.degraded_sources`. The page marks those days ("Himalayas unavailable") and buckets trends by week. There is no correction maths.
- **Composition honesty:** the `source_share` footnote ("Italy: 85% Himalayas") sits under the charts and links to the Data sources page. Italy-based figures are labelled as reflecting the curated company list.
- **Attribution:** a source line ("Job data from Himalayas, Jobicy, … · Data sources") goes under the charts. It is good practice, not a source requirement.

### Closed postings and Himalayas
- Closed jobs feed insights internally, as in [0016](0016-daily-ingestion-sync-design.md). They are never displayed except on the user's own applications.
- **Bounded retention:** each adapter gets a `closedRetentionDays` config. It is **100 for Himalayas** (the 90-day window plus a margin) and unlimited for every other source.
  - The pruning step hard-deletes a source's closed postings whose `first_seen_at` is older than that.
  - Jobs left with no postings are handled as purge-source handles them: a job tied to an application has its title, company, URL and closing day copied to `external_*` ([0029](0029-application-tracker.md)) and `job_id` cleared; other jobs are deleted.
  - Stats already written survive.
  - **Built 2026-12-31** ([#17](https://github.com/AdrianPaval/jobdash/issues/17)): the limits are in `core/sources/rules.ts`, not in the adapters. A closed posting stays while its job is open through another source, because pruning never touches an open job. Himalayas has no adapter yet, so nothing is due.
- [Ask Himalayas about keeping closed postings for statistics](../planning/issues/25-himalayas-closed-postings-permission.md) blocks nothing. A positive reply becomes a permission record, and Himalayas' value becomes unlimited. The same knob serves Adzuna in P2.

### Aggregation step
- **`aggregate(day)` in `core/ingest`** computes every metric **as of day D** from `first_seen_at`, `closed_at` and the jobs' current classification:
  - a job counts as open on D if it was first seen by the end of D and was not closed by then;
  - day boundaries are UTC.

  It is a pure function of the data and the day, so it serves the daily run, a version recompute, catch-up and fixtures.
- **Position:** an isolated step **right after the dictionary step** ([0017](0017-skill-extraction-and-normalization.md)) and before the LLM batch's sleep and poll. The step order is: … sync → dictionary → **aggregate** → LLM batch → housekeeping. Stats arrive the same morning. Today's jobs count as dictionary-only for `skill_required_share` until tomorrow's run.
- **Shape:**
  - one Workflow step per scope (amended 2026-12-31, was per metric × scope: the three skill metrics come from one statement, so they are about the same 50 skills and the expensive part runs once);
  - each step is one `db.batch()` of a `DELETE` and an `INSERT INTO market_stat SELECT …` for `pool_size` and for the skill metrics. The `DELETE` names every role, so that the primary key finds the day without reading the others;
  - `market_day` is written first with `completed_at` null and stamped at the end.
- **Full recompute every day.** Incremental updates would save only reads, which are not the binding cost.
- **Idempotent:** a rerun replaces the day atomically, per metric × scope.
- **Catch-up:** the run also aggregates every day in the last 90 that has no completed `market_day`, from the first day we saw a job on (amended 2026-12-31, was the last 7 days). So the first run fills in the days before this step existed.
- **Failure isolation:** an aggregation failure marks the `ingest_run` `partial` and never changes any `source_run` status. The page keeps showing the last completed day.
- **`version`:** each metric has an integer version in the code config. A bump, or a new metric, makes the next run **recompute the last 90 days** through `aggregate(day)`, as far as the underlying rows still exist (`daysToAggregate` compares `market_day.metric_versions`). Older days keep their old version, and the trend marks the break ("method changed on …").
- **Percentiles** use window functions in SQL: [#22](https://github.com/AdrianPaval/jobdash/issues/22) confirmed them (2027-01-01). Both salary markets are one more step, after the scopes. The fallback, not built:  the salary values are read (at most a few thousand per role × market) and the percentiles are computed in TypeScript, then written in a chunked `db.batch()`.

### Cold start
- **Day one writes a full snapshot.** Shares, pool size, salary, seniority and market-fit work at once, labelled "since <launch date>" until 90 days of history exist.
- **Trend charts** appear after **30 days** of history. "Δ vs 90 days ago" appears after 90 days.
- **Demo and preview:** the same `aggregate(day)` loop backfills a year of stats over `buildFixtureCatalog` (`db:seed` and preview), so the page is never empty in a demo.

### Access and copy
- **Every metric is visible to owner, member and guest.** There are no owner-only insights.
- **Market-fit appears in two places,** with no new metric:
  - the CV page keeps ADR 0020's card;
  - on the insights page, when the role is the active CV's target role, the top-skills list marks each skill ✓ or ✗ against the active CV, with a market-fit headline linking to the CV.
- **The About page** gets **"How insights are computed"** / "Come calcoliamo le tendenze", next to "How scoring works". It covers the requisition unit, the 90-day window, `first_seen_at`, the thresholds, the salary markets, employer closes and the source mix.
- **Every panel** shows a one-line definition, its window, its n and the source line.
- **Labels** (EN / IT):

  | Metric | EN | IT |
  |---|---|---|
  | `pool_size` | Jobs in the last 90 days | Annunci negli ultimi 90 giorni |
  | `skill_demand` | Most requested skills | Competenze più richieste |
  | `skill_required_share` | Asked as required | Richiesta come obbligatoria |
  | `new_jobs` | New jobs | Nuovi annunci |
  | `open_jobs` | Open jobs | Annunci aperti |
  | salary percentiles | Salary range (gross per year) | Retribuzione (RAL) |
  | `salary_disclosed_share` | Jobs stating a salary | Annunci con retribuzione |
  | `seniority_share` | Seniority mix | Livelli richiesti |
  | `time_to_close_p50` | Days until the employer closed it | Giorni alla chiusura da parte dell'azienda |
  | `source_share` | Where the data comes from | Provenienza dei dati |
  | `italy_based` / `remote_italy` | Based in Italy / Remote, open to Italy | In Italia / Da remoto, aperto all'Italia |
  | `skill_share` | Asked in (n% of jobs) | Richiesta nel (n% degli annunci) |
  | market-fit headline | Market fit · covers 14 of the top 30 skills | Aderenza al mercato · copre 14 delle 30 competenze più richieste |
  | skill trend Δ | Δ vs 90 days ago (+3 pts) | Δ rispetto a 90 giorni fa (+3 pp) |
  | remote share / Italy vs Global | Remote and Italy share: Remote · Open to Italy | Quota da remoto e Italia: Da remoto · Aperti all'Italia |
  | top roles (role 0) | Top roles by demand | Ruoli più richiesti |
  | below a threshold | n = 12, too few to show | n = 12, troppo pochi per mostrarlo |
  | cold start | Since 11 Dec 2026 · Trends start on 10 Jan 2027 | Dal 11 dic 2026 · Le tendenze partono il 10 gen 2027 |
  | outage | Shaded weeks: a source was unavailable: Himalayas (w/c 16 Nov) | Settimane ombreggiate: una fonte non era disponibile: Himalayas (sett. dal 16 nov) |
  | version break | Method changed 5 Oct 2026 | Metodo cambiato il 5 ott 2026 |
  | Italy-based caveat | Italy-based figures reflect our curated list of Italian companies, not the whole market. | I dati sull'Italia riflettono il nostro elenco selezionato di aziende italiane, non l'intero mercato. |
  | empty pool | Only 22 mobile developer jobs remote and open to Italy | Solo 22 annunci per sviluppatore mobile da remoto e aperti all'Italia |

  The full page copy (definitions, window lines, the skill-ranking note) is in the prototype's `T` table, [prototypes/24-market-insights-page/PROTOTYPE-index.html](../planning/prototypes/24-market-insights-page/PROTOTYPE-index.html).

### Testing ([0024](0024-testing-strategy.md))
- **Golden fixtures per metric**, at the workerd tier. Small literal datasets are built with factories. Expected values come from hand-worked tables like the example below, never recomputed the way the code does. They cover:
  - **as-of correctness**: a job that closed after D counts as open on D;
  - **requisition dedup**;
  - **the `pending` and backlog exclusions**;
  - **the top-50 cutoff**;
  - **salary**: outliers, both markets, RemoteOK excluded;
  - **employer-close classification**;
  - **an idempotent rerun**;
  - **catch-up**;
  - **downsampling**, including the `new_jobs` weekly sum written before the daily rows go;
  - **a version bump**;
  - **reader thresholds** (`insufficient`).
- **The >100-row writer test:** a day with more than 100 rows per metric is written by `INSERT … SELECT`, and a rerun gives identical rows. The TypeScript percentile fallback, if used, gets the usual chunking test.
- **The salary parser** gets fixture tests on the recorded EN/IT samples.
- **`buildFixtureCatalog` gains a year of history:**
  - closes with every `close_reason`;
  - backlog postings;
  - EUR and USD salaries;
  - seniority values;
  - multi-city requisitions;
  - Italy-based jobs.
- **`pnpm bench:insights`** runs a one-year backfill over the 20k catalog through `aggregate(day)`. It is not a CI gate; it is [#19](https://github.com/AdrianPaval/jobdash/issues/19)'s remote-D1 check.
- **An insights journey** comes with the P2 implementation ticket.

**Worked example (a golden fixture).** Role Frontend Developer, scope `remote`, day D:

| Job | Requisition | Status | React |
|---|---|---|---|
| J1, Milan | R1 (Acme, "Frontend Developer") | done | required |
| J2, Rome | R1 | done | preferred |
| J3 | R2 | dictionary | unspecified |
| J4 | R3 | pending | — |

- `pool_size` = **2** (R1 and R2; R3 is pending).
- `skill_demand(React)` = (2 for R1 at its highest importance, + 1 for R2) ÷ 2 × 1.0 = **1.5**.
- `skill_required_share(React)` = 1 of 1 `done` requisitions with React = **1.0**, n = 1, so the reader returns `insufficient`.

## Verified (2026-12-31)

[#19](https://github.com/AdrianPaval/jobdash/issues/19) ran the real statements with `pnpm bench:insights` on a D1 database in WEUR, made for this and deleted. The jobs were made up, with 19 skills each.

- **`WITHOUT ROWID` works on D1: yes.** `market_stat` uses it. Drizzle can't write it, so its migration was edited by hand.
- **Window functions work on D1: yes,** `ROW_NUMBER() OVER` and a named `WINDOW` alike. The fallbacks aren't needed.
- **Each batch stays far below the 30-second limit:**

  | Jobs in 90 days | `job_skill` rows | Slowest batch | Rows read, all four scopes | Batches D1 refused |
  |---|---|---|---|---|
  | 20,000 (we expect about 13,000) | 380,540 | 0.8 s (`global`) | 5.0M | 0 of 12 |
  | 80,000 (research 22's worst case) | 1,522,160 | 3.5 s (`global`) | about 16.9M | 3 of 12 |

  D1 refuses work for ten seconds after too much of it ("overloaded"), so each step is tried up to five times.
- **Rows written:** at most 24,166 a day, so 8.8M a year, of 50M included each month. A second run on the same day writes twice as many, because it deletes the first ones.
- **With new and open jobs (2027-01-01, [#21](https://github.com/AdrianPaval/jobdash/issues/21)):** on a local database, before and after. All four scopes read 5.4M rows instead of 5.0M for 20,000 jobs, and 18.3M instead of 16.9M for 80,000. The slowest batch took at most 3.4 s instead of 3.0 s, and a day has 24,332 rows instead of 24,166. The made-up jobs have no postings, so looking up what was backlog isn't in these figures.

- **With salaries (2027-01-01, [#22](https://github.com/AdrianPaval/jobdash/issues/22)):** on a local database, one batch for both markets took 0.3 s at most for 20,000 jobs and 3.2 s for 80,000. It reads about 11 rows for each job, and writes 116 rows a day.

## Alternatives considered

- **Metric-first page** (a grid of market-wide charts with role as a filter). Rejected: market-fit and the 90-day pool are role-centred, and the stored grain follows the page.
- **Counting jobs as they are.** Rejected: big multi-city employers inflate demand.
- **Exclude closed Himalayas postings** from the pool. Rejected: it biases the pool towards long-lived listings from the biggest source. Bounded retention keeps the window honest and the cache reading defensible.
- **Snapshots of open jobs only.** Rejected: it biases demand towards slow-to-fill jobs and drops time-to-close.
- **Incremental aggregation.** Rejected: it saves reads, which are nearly free, and adds state to get wrong.
- **Every role × skill pair stored.** Rejected: about 14 GB a year.
- **Integer metric and scope codes.** Rejected: once capped and downsampled, the saving is tens of MB a year.
- **One "Italy" salary band** or a Global band. Rejected: they mix EUR Italian salaries with USD global ones.
- **Writer-side suppression** of small samples. Rejected: thresholds would be fixed in history. Reader-side, they stay one config shared with market-fit.
- **Aggregating after the LLM batch.** Rejected: the batch can take up to 24 h, so stats would arrive a day late and overlap the next run.
- **Skill co-occurrence and seniority slices now.** Deferred: each multiplies stored rows. The rows per year justify them only once real data shows demand.

## Consequences

- **Amends [0018](0018-core-data-model.md)** (expand migrations):
  - `market_stat` takes the final shape above, gaining `bucket` and `version`, with the reordered PK;
  - new table `market_day`;
  - `job.requisition_key` TEXT, indexed `(requisition_key)`, plus an index `(first_seen_at)` for 90-day pool scans;
  - on `posting`: `is_backlog` INT, `salary_origin` (field | text) and `salary_parser_version`;
  - scope gains the insight-only values `italy_based` and `remote_italy`, plus the count scope `remote_italy_ok` (remote AND Italy-eligible), which Search's job flags already express.
- **The page** is decided in [Prototype the market insights page](../planning/issues/24-prototype-market-insights-page.md); see DESIGN.md's "Market insights page", "Charts" and "Thin-sample mark". The scope is Search's toggles, as **one shared per-user setting**: `user_pref.scope_remote`/`scope_italy`, both on by default ([0026](0026-cv-content-schema-cloning-and-active-cv.md)).
- **Amends [0020](0020-relevancy-and-market-fit-scoring.md):**
  - the pool counts **requisitions** past `pending`;
  - `skill_required_share` uses `done` requisitions only;
  - the ≥30 threshold lives in the shared threshold config, and an insufficient pool reaches market-fit as `insufficient`;
  - market-fit can also be read for the `remote_italy_ok` scope;
  - the gap list's "asked in 42%" reads `skill_share`.
- **Amends [0016](0016-daily-ingestion-sync-design.md):**
  - the `closedRetentionDays` adapter config (Himalayas 100) and its pruning;
  - the step order sync → dictionary → aggregate → LLM batch → housekeeping;
  - `is_backlog` set on a source's first successful run.
- **Extends [0024](0024-testing-strategy.md):** the fixture catalog's history, and `pnpm bench:insights`.
- **New task:** [Ask Himalayas about keeping closed postings for statistics](../planning/issues/25-himalayas-closed-postings-permission.md).
- **Approximations accepted for as-of recomputes:** reopened jobs lose their earlier close (`closed_at` is cleared), and skills and roles are today's classification. Only each run's own day is fully authoritative.
- **To verify in [#19](https://github.com/AdrianPaval/jobdash/issues/19)** (percentiles in [#22](https://github.com/AdrianPaval/jobdash/issues/22)):
  - done, see Verified above.
