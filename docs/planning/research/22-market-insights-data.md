# Research: data, terms, D1 limits and charting for market insights

Researched 2026-12-23. Sources: each job source's own docs, terms pages and live feeds; Cloudflare's D1, Workers and Workflows docs; the npm registry; and the chart libraries' own docs and repos. Every claim cites a source in the Sources list at the end, e.g. [S2]. It builds on [research 02](02-job-source-apis.md) and [research 11](11-additional-sources.md) and doesn't repeat them.

**PROBE** marks something I measured myself:
- [P1] live samples fetched on 2026-12-23, about 1,800 postings in total;
- [P2] a synthetic one-year SQLite aggregation;
- [P3] esbuild bundles and `renderToString` runs;
- [P4] the `dataviz` palette validator.

The scripts and samples are listed under Sources. **UNVERIFIED** marks a claim no primary source confirms; the reason is given.

It answers [issue 22](../issues/22-research-market-insights-data.md) and feeds [Decide the market insights catalogue and aggregation](../issues/23-market-insights-catalogue.md).

## Summary

- **Salary is uneven, and an "Italy" salary band mixes two markets.**
  - **Structured salary** (currency and period present):
    - remote boards: Jobicy 57%, Himalayas 37%, RemoteOK 18% (numbers only, no currency or period field);
    - Lever: Prima 85% overall, **100% of its Italian jobs**.
  - **Free text only:**
    - Remotive (10 of its 12 jobs);
    - WWR, in the description, with 32–63% mentioning an amount depending on the feed;
    - Greenhouse, in `content`: Datadog 100% for US jobs, 16% elsewhere;
    - Ashby: Satispay's `compensation` field is empty, but **36 of its 55 Italian jobs** carry a salary line in the description, as an annual gross range in English or Italian.
  - **Italy-eligible remote jobs** rarely carry a salary: tech jobs on Himalayas 12% (5/40), on Jobicy 19% (15/80). When they do, it is mostly USD from global employers [P1].
- **Italy's pay-transparency law is pushing salaries into Italian adverts.** Legislative Decree 96/2026 has been in force since 7 June 2026 and requires the starting salary or range *in the advert* [S25]. Indeed measured Italian postings with a salary at 36% in March 2026 [S23] and 61% in July 2026 (reported by the press) [S24]. Expect Italy-based salaries to grow, but in Ashby they arrive as description text, not fields. That needs an EN/IT description parser.
- **`posted_at` can't be trusted as "first published" on the biggest sources.**
  - **Himalayas:** `pubDate` is *"when the job was last updated"* [S2]. 200 of the 200 newest browse items were dated today [P1].
  - **Ashby:** `publishedAt` is the last-published date [S11].
  - **WWR:** renewed items keep pubDates from 2023–2024 while their `expires_at` rolls forward to January 2027 [P1].
  - **Expiry dates are mechanical:** Himalayas pub+60 days (337/400), Jobicy pub+30/31 days (590/600), WWR pub+30 days (388/419) [P1]. They mark the end of a paid listing, not a hire.
  - **Use our own `first_seen_at` as the time axis**, and compute time-to-close only where an employer-driven close is observed: absence from a full ATS board, Himalayas 410, or Jobicy `closed`.
- **Surprise: RemoteOK's API returns only the newest 100 jobs**, all under 5.1 days old [P1]. It is a rolling window, like Jobicy's 7 days [S4]. ADR 0016's "absent 2 runs → closed" rule would close RemoteOK jobs that merely scrolled off. Also, WWR's full-stack feed held **319** items, not the 100 research 11 assumed (the all-jobs feed held 100) [P1]. **Remotive's public feed held 12 jobs** in total [P1].
- **Other dimensions:**
  - **Seniority:** only Himalayas (100%, an enum) and Jobicy (80%) carry it [S2][P1]. Everything else relies on ADR 0018's title classifier.
  - **Employment type:** nearly universal, except RemoteOK, but the vocabularies differ.
  - **Work mode:** only meaningful on ATS boards (Lever 100%, Ashby 72%, Greenhouse 0%).
  - **Company size and company industry:** **no** P1 source provides either. Jobicy's `jobIndustry` is the job function.
- **Terms:**
  - **No P1 source forbids aggregate statistics, and none requires attribution on charts.** Attribution clauses attach to displayed listings.
  - **Only Jobicy explicitly allows keeping data and derived outputs** with no fixed retention [S4].
  - **The real tension is Himalayas:** *"remove jobs once they expire"* and *"must not collect or republish data in bulk"* [S3]. Keeping its closed postings' metadata for history is an interpretation. An aggregate written while a job is open is the safer reading.
- **D1: reads are effectively free; the stored row count is the binding cost** [S14][S15][P2].
  - **The run:** a full daily recompute of the ADR 0020 metrics over a 90-day pool of about 82k jobs and 1.2M `job_skill` rows took 3–5 s per scope with `INSERT … SELECT` in local SQLite. That means no bound parameters and about 4–5M rows read a day, roughly 0.5% of the 25 billion rows a month included.
  - **Uncapped `market_stat` long format:** storing every role × skill × scope wrote **467k rows a day**. That is about 28M row-writes a month (56% of the 50M included) and **about 14 GB a year**, over D1's 10 GB database limit within a year.
  - **Capped:** the top 50 skills per role × scope brings it to about 18k rows a day, about 1.1M writes a month and about 0.6 GB a year (about 0.2 GB with `WITHOUT ROWID` and integer codes).
- **Charts [P3]:**
  - **Recharts 3.11.3 renders an empty `<div>` on the server** and ships 135 KB gzipped for a bar plus a line. Its `accessibilityLayer` keyboard support is on by default [S21].
  - **visx 4.0.0** (24 KB gz) and **hand-rolled SVG with d3-scale/d3-shape** (15 KB gz) render full SVG in Server Components.
  - **Observable Plot 0.6.19** needs a DOM `document` (103 KB gz).
  - **Nivo 0.99.0** renders on the server at fixed sizes (110 KB gz), but its last release was 2025-05-23.
  - **DESIGN.md has no chart palette:** its ink blue fails the dataviz lightness band [P4], and yellow, vermilion and green are reserved.
- **Comparable products** show these metrics:
  - skill rank and "% of ads citing", with year-on-year change;
  - salary percentiles with "number of salaries quoted";
  - co-occurring skills and location splits (ITJobsWatch) [S26];
  - a postings index, remote/hybrid share and pay-transparency share (Indeed Hiring Lab) [S23][S27].

  All of them show the sample size next to salary figures.

## Versions on 2026-12-23

| Package | Latest | What matters here |
|---|---|---|
| `recharts` | 3.11.3 (2026-11-29) | peer React 16.8–19. Dependencies: `@reduxjs/toolkit`, `react-redux`, `immer`, `reselect`, `victory-vendor` [S1] |
| `@visx/shape`, `@visx/scale`, `@visx/axis`, `@visx/group` | 4.0.0 (2026-06-11) | peer React 18/19. `@visx/xychart` also needs `@react-spring/web` [S1] |
| `@observablehq/plot` | 0.6.19 (2026-11-05) | no React peer; makes DOM nodes through `document` [S1][S22] |
| `@nivo/core`, `@nivo/bar`, `@nivo/line` | 0.99.0 (2025-05-23) | peer React 16.14–19; no release for about 19 months [S1] |
| `d3-scale` / `d3-shape` | 4.0.3 / 3.2.1 | ISC [S1] |
| `chart.js` + `react-chartjs-2` | 4.6.3 + 6.0.2 | canvas only (no SVG for screen readers or SSR); not assessed further [S1] |
| `@mui/x-charts` | 9.20.0 | peer `@mui/material` + Emotion; conflicts with Tailwind + shadcn; excluded [S1] |
| `echarts` | 6.1.0 | 60 MB unpacked; excluded on size [S1] |
| `react` (probe) | 19.3.1 | — |
| SQLite (probe) | 3.50.4 (Python 3.13) | stands in for D1; **not** D1 timings |
| esbuild (probe) | 0.28.2 | — |

## 1. What the P1 sources provide

### 1.1 Live sample [P1]

These samples were fetched once on 2026-12-23 with User-Agent `JobDashboard-research/1.0`:
- **Himalayas:** 10 browse pages + 5 `country=Italy` pages + 5 `q=software engineer` pages, keyless, 20 per page, 400 unique jobs.
- **Jobicy:** 5 × 100 newest + 100 `geo=italy`.
- **Remotive:** one fetch of the full feed: 12 jobs.
- **RemoteOK:** the full dump, 100 jobs.
- **WWR:** the all-jobs RSS (100 items) + the full-stack feed (319).
- **Ashby:** Satispay, Mollie and Qonto (172 listed jobs).
- **Lever EU:** Prima (87).
- **Greenhouse:** Datadog (385) + Facile.it (3).

**How the rows were labelled:**
- **"Tech"** comes from the source's category field, with a title-keyword fallback.
- **"Italy" for remote boards** means Italy-eligible: geo or location text names Italy, Europe, EMEA, or Anywhere/Worldwide (the ADR 0016 Italy filter).
- **"Italy" for ATS boards** means the job is located in Italy.
- **"Parseable"** means a numeric min or max with a known currency *and* period.

These samples are small and taken on a single day, so read them as orders of magnitude.

| Source | n | Has salary | Parseable | Tech: parseable | Italy: parseable | Tech & Italy: parseable |
|---|---|---|---|---|---|---|
| Himalayas | 400 | 37% | 37% | 37% (70/190) | 26% (29/111) | **12% (5/40)** |
| Jobicy | 600 | 57% | 57% | 57% (198/346) | 25% (33/131) | **19% (15/80)** |
| Remotive | 12 | 83% (text) | 75% with an assumed period | 3/5 | 4/7 | 1/3 |
| RemoteOK | 100 | 18% | 0% strictly (no currency or period field) | 7/49 have numbers | 0/9 | 0/3 |
| WWR | 100 all + 319 full-stack | text only | 32% (all feed) – 63% (full-stack) mention an amount near a pay keyword | — | — | — |
| Ashby (3 boards) | 172 | `compensation` field: 1/172 | description text: Satispay 50/74, Mollie 0/41, Qonto 0/57 | — | **Satispay 36/55** | — |
| Lever (Prima) | 87 | 85% | 85% | 100% (59/59) | **100% (37/37)** | **100% (28/28)** |
| Greenhouse (Datadog, Facile) | 388 | text in `content` | 58%: **US 193/193, non-US 31/195** | 53% | 0/2 | 0/1 |
| Jooble | — | **UNVERIFIED** (no key): `salary` is a formatted string `"{min} - {max} {currency}"`, example `"17,600 UAH"` [S10] | — | — | — | — |

**Formats seen:**
- **Himalayas:** `minSalary`/`maxSalary` in the stated period, an ISO-4217 `currency`, and `salaryPeriod` ∈ hourly, weekly, fortnightly, monthly, annual, where **annual is the default** [S2]. Sample: USD 111, EUR 24, CAD 8; annual 110, hourly 24, monthly 13, weekly 2 [P1].
- **Jobicy:** `salaryMin/Max/Currency/Period`. Sample: USD 221, CAD 52, EUR 38, GBP 23; yearly 326, hourly 16 [P1].
- **Remotive:** free text, *"usually a yearly salary range, in USD"* [S5]. Live values include yearly ranges with irregular separators, hourly and monthly ranges, and on-target earnings [P1], so "yearly USD" doesn't hold reliably.
- **RemoteOK:** `salary_min`/`salary_max` integers, where 0 means not stated [S7 / research 02]. No currency or period field. The values (69,800–220,000) look like annual USD. That is **UNVERIFIED**: no doc states it.
- **WWR:** inside the description HTML, as a gross yearly range with a currency code, as separate dollar ranges per US state, or with no figure at all [P1].
- **Ashby:** the `compensation` object is empty unless the employer opts in to show it [S11][P1]. Satispay writes Italian and English salary lines in its own text, with the symbol before or after the number, dot or comma as thousands separator, optional decimals, and single "from" amounts [P1].
- **Lever:** `salaryRange {min, max, currency, interval}`; every sample item was `per-year-salary`, and 5 of 74 had min = max [P1].

**How well `salary_annual_eur_min/max` (ADR 0018) can be filled:**
- **Reliable:**
  - Himalayas, Jobicy and Lever: structured fields; FX and hours config needed for non-EUR and non-annual values.
  - Ashby or WWR salaries written as currency + range + period, using a tested regex.
- **Assumption-based:** RemoteOK (assume USD annual) and Remotive (text, mixed periods).
- **Unreliable:** Greenhouse `content` text: many US ranges are per state or per level, so there are several ranges per posting [P1].
- **Snippet strings:** Jooble.

### 1.2 Dates and close signals

| Source | `posted_at` means | Sample age (median / p90 / max days) [P1] | Expiry | Close signal that reflects the employer |
|---|---|---|---|---|
| Himalayas | last updated [S2] | 0.2 / 33 / 60 | `expiryDate`, *"the latest the job stays listed… Jobs can close earlier"* [S2]; = pub+60 days in 337/400 | single-job **410** [S2] |
| Jobicy | publication; 7-day window, 3 h delay [S4] | 1.3 / 2.5 / 6.1 | `expiryDate` = pub+30/31 days in 590/600 | `/api/jobs/status` `closed` (expired, filled or past expiry: *no* filled-vs-expired split) [S4 / research 02]. *"A job leaving this window may still be open"* [S4] |
| Remotive | publication, delayed 24 h [S5] | 15.6 / 20.7 / 29.1 | none | absence only; tiny feed (12 jobs) |
| RemoteOK | `date`/`epoch` | 3.0 / 4.5 / **5.1** | none | **none usable**: the API returns only the newest 100 jobs, so absence ≠ closed |
| WWR | original pubDate (renewals keep it: items from 2023–2024 had `expires_at` in January 2027) | 18 / 29 / 1,281 | `expires_at` = pub+30 days for 388/419, refreshed on renewal | `expires_at`, absence (with feed caps, see below) |
| Ashby | `publishedAt`, last published [S11] | 39 / 183 / 939 | none | absence from the full board (strong) |
| Lever | `createdAt` | 231 / 826 / 988 | none | absence from the full board (strong) |
| Greenhouse | `first_published` (+ `updated_at`, a median of 70 days later); `application_deadline` field present but null in the sample | 77 / 489 / 2,807 | rare | absence from the full board (strong) |
| Jooble | `updated`, an *"ISO timestamp of the last vacancy update"* [S10] | — | none | absence, weak (keyword search) |

**What this means:**
- **Trend axis.** "New postings per day" must use our own `first_seen_at`. Source dates are last-updated on Himalayas and Ashby, and renewal-stable on WWR. Day one of ingestion will show a backlog bulge, because every open job is "first seen" at once.
- **Time-to-close is meaningful only for some sources:** ATS boards (full-board absence, with a true creation date on Lever and Greenhouse), Himalayas 410, and Jobicy `closed`. Expiry-driven closes measure the length of a listing package (30 or 60 days), not hiring speed.
  - **RemoteOK, Jooble and Remotive** should be excluded from time-to-close.
  - **RemoteOK's** ADR 0016 absence rule needs revisiting: it would close jobs that only scrolled out of the 100-item window.
- **Reposts.** Within one sample, these shares of postings repeated the same company + title: Greenhouse 106/388 (multi-location requisitions), Lever 32/87, Jobicy 33/600, WWR 20/419 (the same `guid` appears across category feeds), Himalayas 11/400 [P1]. ADR 0016's fingerprint includes a location bucket, so one multi-city requisition counts several times. That inflates "demand" for large employers.
- **WWR feed caps aren't uniform.** The full-stack feed returned 319 items, and the all-jobs feed 100 [P1]. Research 11 said 100 per feed.

### 1.3 Other dimensions [P1]

| Dimension | Himalayas | Jobicy | Remotive | RemoteOK | WWR | Ashby | Lever | Greenhouse |
|---|---|---|---|---|---|---|---|---|
| Seniority | 100%: Entry-level, Mid-level, Senior, Manager, Director, Executive [S2] | 80% (`jobLevel`, excluding "Any") | — | — | — | — | — | — |
| Employment type | 100% (7 values [S2]) | 100% | 100% | — | 100% (Full-Time 305, Contract 14) | 100% | 91% (`commitment`) | 99% (metadata "Time Type") |
| Work mode | remote by definition | remote | remote | remote | remote | 72% `workplaceType` | 100% | 0% (location text) |
| Eligible countries | structured `locationRestrictions` (empty = worldwide) | `jobGeo` text | text | text | `region` + flag-emoji country list | address country | `country` ISO | location text |
| Company size / industry | — | `jobIndustry` = job function, not company | — | — | — | — | — | — |

Seniority, role and work mode across all sources depend on ADR 0018's classifiers: the title dictionary plus LLM for seniority and role, and the location rules for work mode. Company size and industry can't be sliced at all.

**Scope composition caveat.** Himalayas alone had 5,091 remote jobs open to Italy (`country=Italy` totalCount, all categories) [P1]. The P1 ATS seed contributes about 100 Italy-located jobs, two-thirds of them from Satispay and Prima [P1 / research 11]. So "Italy" metrics are dominated by remote-open-to-Italy postings from global employers. Italian on-site and hybrid figures reflect the hand-picked company list, not the Italian market.

## 2. Terms for aggregated and derived statistics

| Source | Storage and retention | Aggregates / derived data | Attribution scope |
|---|---|---|---|
| Jobicy | *"You may store, cache, process, and retain Jobicy API data without a fixed retention period."* Expired or closed roles must be marked unavailable and kept out of active listings [S4] | *"You may use AI models to analyze job data and generate derived outputs… stored and reused without a separate retention limit"* (skills, summaries, matching scores). Its dataset is promoted for *"labor-market research"* [S4] | when *"displaying listings"* [S4] |
| Himalayas | 113(d): *"Cache job data where you can… and remove jobs once they expire."* 30A: API use is allowed, but you *"must not collect or republish data in bulk."* 46: *"Himalayas is not a storage service"* [S3] | not addressed [S2][S3] | *"Clearly identify Himalayas as the source of the jobs"* (113(b)) [S3] |
| Remotive | not addressed; access is *"granted so that developers can share our jobs further"* [S5][S6] | not addressed | link back + name Remotive *"in order to Remotive to get traffic from your listing"* [S6] |
| RemoteOK | not addressed | not addressed | link back with follow + name [S7] |
| WWR | RSS: *"Anyone can use the feed, all we ask is that you attribute the links back"* [S8]. Terms updated **2026-12-23** (today): a *"limited-purpose right to access and use the Materials"*, with no scraping, data-mining or statistics clause found [S9] | not addressed | links back [S8] |
| Jooble | **UNVERIFIED**: no ToS found; the REST doc has no storage or attribution wording [S10] | — | — |
| Ashby / Greenhouse / Lever | no published terms for the public board APIs (research 11) | — | employer credit (ADR 0019) |
| P2: Adzuna, 4dayweek | closed jobs removed from live display; 4dayweek forbids a *"substantially similar database"* and requires deletion within 30 days of revocation (research 02/11) | not addressed | — |

**Reading:**
- **No P1 source restricts publishing aggregate statistics.** None mentions statistics at all, except Jobicy, which permits derived outputs.
- **No source asks for attribution on charts.** Every attribution clause is about displayed listings or jobs. A source line on the insights page ("Job data from Himalayas, Jobicy, … · see Data sources") is good practice and consistent with ADR 0016's credits section. It is not a stated requirement.
- **The open question is keeping *closed* postings as rows.** Jobicy explicitly allows it. Himalayas' 113(d) literally says to remove expired jobs. Research 02's "internal history and statistics only" remains an interpretation for Himalayas (and for Adzuna in P2).

  Two ways for the catalogue to reduce the risk:
  - prefer metrics that a daily snapshot can compute from **open** postings and freeze into `market_stat`, which survives a purge as ADR 0019 already states;
  - or ask Himalayas, as with Adzuna and 4dayweek.

  Note that ADR 0020's 90-day pool counts **closed** jobs, so for Himalayas rows it depends on that interpretation.

## 3. D1 and Workflows limits for a daily aggregation step

### 3.1 Platform numbers (Workers Paid)

| Item | Limit or price | Source |
|---|---|---|
| Rows read | 25 billion/month included, then $0.001 per million | [S14] |
| Rows written | 50 million/month included, then $1.00 per million; *"Indexes will add an additional written row when writes include the indexed column"* | [S14] |
| Storage | 5 GB included, then $0.75/GB-month; **10 GB per database** | [S14][S15] |
| Query duration | **30 s max**, which *"also covers the entire batch call"* | [S15] |
| Bound parameters | 100 per statement; statement length 100 KB; result size 50 MB (from 2026-11-04) | [S15] |
| Batch | per-statement limits apply inside `batch()`, which counts as one query (2,000 statements in one batch is fine) | [S15] |
| Concurrency | each database is single-threaded: *"processes one query at a time"*; chunk large writes at about 1,000 rows | [S15] |
| Worker memory | 128 MB per isolate; D1 result serialization counts toward it | [S18][S15] |
| Workflow step CPU | 30 s by default, configurable to 5 min (`limits.cpu_ms`); wall-clock per step unlimited; I/O waits don't count | [S16] |
| Workflow steps | 10,000 per instance (up to 25,000); step return value 1 MiB; state 1 GB | [S16] |
| Workflow billing | **steps: 500,000/month included, then $0.80 per 100k; storage 1 GB-month included** (step and storage billing since 2026-08-10) | [S17] |
| SQL features | `WITHOUT ROWID` tables exist (`PRAGMA table_list` `wr`); FTS5, JSON and math extensions; window functions **not documented** | [S20] |

### 3.2 Measured aggregation cost [P2]

**Synthetic seed:** 365 days × 900 new jobs a day = 328,500 jobs (29k open), 10–20 skills each (4.93M `job_skill` rows), 60 roles, 1,500 Zipf-distributed skills, ADR 0018/0020 columns and indexes. That is 293 MB without descriptions.

**Aggregation:** ADR 0020's three metrics over a rolling 90-day pool (about 82k jobs), per scope. Each was one `INSERT OR REPLACE INTO market_stat SELECT … GROUP BY role_id, skill_id`.

| Step | Local SQLite time | Rows written |
|---|---|---|
| `pool_size`, per scope | 0.8–1.0 s | 60 |
| `skill_demand` + `skill_required_share`, per scope | 3.3–4.7 s | 143k–167k |
| one day, all three scopes, every role × skill pair | about 14 s in total | **467,170** |
| the same, keeping only the top 50 skills per role × scope × metric | — | about 18,000 |
| full-history skill counts (4.9M rows) | 0.3 s | — |

**Bytes per `market_stat` row, after VACUUM:**
- ADR 0018 layout (rowid table, text `metric` and `scope`, composite PK): **84–90 B**;
- `WITHOUT ROWID` with text codes: 44 B;
- `WITHOUT ROWID` with integer codes: **25 B**.

These are local SQLite timings on a desktop. D1 adds network and Durable Object overhead and is **not** measured here. A Phase 0 check should run the same queries on remote D1 and read `meta.rows_read` / `rows_written`.

### 3.3 What it costs a month

These estimates are derived from the probe and the prices above.

| Scenario | Rows read/month | Rows written/month | `market_stat` growth |
|---|---|---|---|
| Full daily recompute of ADR 0020 metrics, all role × skill pairs stored | about 130–150M (under 1% of included) | about 28M (467k rows × table + PK index); 56% of included | about 40 MB/day ≈ **14 GB/year**, which breaks the 10 GB limit within a year |
| Same, `WITHOUT ROWID` + integer codes | same | about 14M | about 4.3 GB/year (over the 5 GB included storage in a little over a year) |
| Full recompute, **top 50 skills per role × scope**, rowid layout | same | about 1.1M | about 0.55 GB/year |
| Top 50 + `WITHOUT ROWID` + integer codes | same | about 0.55M | about 0.17 GB/year |
| Extra metrics computed over the whole history daily (e.g. 5 scans of a 2-year, 10M-row `job_skill`) | +about 1.5B (6% of included) | — | — |

**Conclusions:**
- **Full recompute is affordable.** An incremental step saves only reads, which are not the binding cost, and adds state to get wrong.
- **The binding numbers are rows stored per day, and the 30 s per query or batch.** Split the work into one `INSERT … SELECT` per metric and scope. Each took up to about 5 s locally. Writes made this way need **no bound parameters**, so ADR 0003's 100-parameter chunking applies only if aggregates are computed in TypeScript and written back.
- **Idempotency.** A `db.batch([DELETE … WHERE day = ?, INSERT … SELECT …])` per metric replaces a day atomically on rerun [S15 / research 20: D1 rolls back a failed batch]. A rerun doubles that day's writes.
- **Single-threaded D1.** Each aggregation query blocks the database for its duration [S15]. At 03:17 UTC this is harmless. Keep queries short rather than one big statement.
- **Workflow CPU.** SQL runs inside D1; the step mostly waits on I/O, which doesn't count toward step CPU [S16]. The aggregation adds only a handful of billed steps a day.

## 4. Charting on React 19 / Next.js 16 / OpenNext

What the `dataviz` method asks of any library:
- every chart has a table view;
- a legend for 2 or more series, plus direct labels;
- hover or tooltip on HTML/SVG charts;
- no dual axes;
- dark mode as separately validated steps;
- texture for the colour-blind, print and forced-colours case;
- categorical hues in a fixed order.

DESIGN.md adds:
- WCAG 2.2 AA, never colour alone;
- tabular numbers;
- reduced motion;
- tokens as CSS custom properties.

| Option | Version | Bundle for bar + line, react external, min+gz [P3] | Server render [P3] | Accessibility | Theming / i18n |
|---|---|---|---|---|---|
| **Recharts** | 3.11.3 | **135 KB** | **renders an empty `div.recharts-wrapper` with no SVG.** The chart appears only after hydration (internal Redux store), so no-JS and first paint are empty | `accessibilityLayer` is on by default in 3.x [S21]: tab into the chart, arrow keys between points (`keyboardEventsMiddleware`) [P3]. No data table | props and CSS; formatters accept `Intl` functions |
| **visx** | 4.0.0 | **24 KB** (`shape`, `scale`, `axis`, `group`) | full SVG through `renderToString` | primitives only: roles, labels, focus and tooltips are yours to build | full control; style with CSS custom properties |
| **Observable Plot** | 0.6.19 | 103 KB | **throws without a DOM** (`documentElement` undefined). SSR needs a virtual DOM passed as `document` [S22]; on workerd that is **UNVERIFIED** | `ariaLabel`/`ariaDescription` options; pointer `tip`, no keyboard navigation [P3] | not React; d3 formats, or your own `Intl` tick formatters |
| **Nivo** | 0.99.0 (2025-05-23) | 110 KB | SVG at fixed sizes, `role="img"`; `Responsive*` components measure on the client | `ariaLabel`, `role`, `isFocusable` on bars [P3] | theme object, not CSS variables; about 19 months without a release |
| **Hand-rolled SVG** + `d3-scale`/`d3-shape` | 4.0.3 / 3.2.1 | **15 KB** | full SVG in a Server Component | everything built in: `<figure>`, `<figcaption>`, a `<table>` view, focusable marks | full control |

**i18n on Workers:**
- `Intl` is supported [S19].
- `wrangler dev` runs with TZ=UTC *"to match the production Cloudflare runtime"* [S19]. So server-rendered dates and day buckets must pass `timeZone: 'Europe/Rome'` (or use UTC throughout) explicitly.
- `Intl.NumberFormat('it-IT')` gives `1.234,5`; EN gives `1,234.5`.
- ICU data coverage on workerd isn't documented (**UNVERIFIED**). Cover it with a Phase 0 test that formats `it-IT` numbers and dates in the deployed Worker.

**Palette [P4]:**
- DESIGN.md defines no chart colours.
- Running `validate_palette.js` on single slots: ink blue `#17306B` on white fails the categorical lightness band (L = 0.327). Stamp-dark `#A9BEF2` on the dark sheet fails both the band and the chroma floor (it reads grey).
- Yellow is reserved for the next action, vermilion for a missing skill, and green for "on your CV".
- **The insights page needs a validated chart palette added to DESIGN.md**: a sequential ink ramp plus a few categorical slots, in light and dark, before any multi-series chart.

**Fit:**
- **visx or hand-rolled SVG in Server Components** fits the stack and DESIGN.md best: zero or small JS, SVG present in the HTML, a `<table>` view rendered next to it, and a small client island only for hover and focus.
- **Recharts** is the fastest to build with and has keyboard navigation built in. It costs 135 KB of client JS and an empty server render, and the table view and no-colour-alone encoding are still yours to build.

## 5. What comparable products show

- **ITJobsWatch (UK), per skill** [S26]:
  - rank and year-on-year rank change, comparing "6 months to 23 Dec 2026", "Same period 2025" and "Same period 2024";
  - "Permanent jobs citing" and "As % of all permanent jobs", plus the share within its category;
  - **"Number of salaries quoted"** with 10/25/50/75/90th percentiles and median year-on-year change, plus a London vs rest split;
  - vacancy-trend and salary-trend charts and a salary histogram;
  - top locations;
  - **top 30 co-occurring skills** ("Share", "Job Ads").
- **Indeed Hiring Lab:**
  - pay-transparency share by country, monthly: unique postings with a salary ÷ all unique postings. Italy was 36% in March 2026, the UK 56%, Germany 12% [S23];
  - a remote/hybrid job tracker, which its methodology says shows growth trends rather than exact shares, because remote and hybrid keywords overlap [S27];
  - a job postings index against a pre-pandemic baseline [S27].
- **Common pattern:** six-month or 90-day windows compared with the same period last year, shares rather than raw counts, percentiles rather than means, sample size shown next to salary, and co-occurrence as a list rather than a network chart.

## Implications for the catalogue decision

- **Salary:**
  - Show bands only where n ≥ 30 (ADR 0020's threshold).
  - Show them by role family, not per skill.
  - Split **Italy-based** (mostly EUR, ATS boards plus Jobicy/Himalayas jobs located in Italy) from **remote open to Italy** (mostly USD). A single "Italy" band mixes two markets.
  - Count only parseable, non-predicted salaries.
  - Show "salaries quoted: n".
  - Add the EN/IT description salary parser for Ashby and WWR as its own versioned, fixture-tested step. Italy's law makes this more valuable each month.
- **Time axis:**
  - Build "new postings" and every trend on `first_seen_at`.
  - Start trends only after a warm-up, at least 30 days, to get past the day-one backlog.
- **Time-to-close:** only for employer-driven closes (ATS absence, Himalayas 410, Jobicy `closed`). Label it as such, and exclude expiry-driven and window-driven sources (RemoteOK, Jooble, Remotive).
- **Slicing dimensions:** role family, seniority (classifier), scope, skill. Not company size or industry. Work mode only within ATS data.
- **Demand counts:** decide whether a multi-location requisition counts once, by company + title within a window. Without that, big boards (Greenhouse, Lever) inflate demand.
- **Storage:**
  - Cap stored role × skill rows (e.g. the top 50 per role × scope) or apply a minimum-sample floor.
  - Consider `WITHOUT ROWID` with integer metric and scope codes.
  - Keep daily rows for rolling-window metrics only as long as trends need them (e.g. downsample to weekly after 90 days).
- **Aggregation step:** full recompute, one `INSERT … SELECT` per metric × scope inside a `batch()` with a `DELETE` for the day, running after extraction and before housekeeping.
- **Terms:** freeze what can be computed from open postings into `market_stat`. Decide whether Himalayas' closed rows may feed the 90-day pool, or ask Himalayas. Put a source line under the charts.
- **Charts:** SVG rendered on the server (visx or hand-rolled) with a table view per chart. Add a chart palette to DESIGN.md first.

### Phase 0 checks this adds
1. Run the ADR 0020 aggregation `INSERT … SELECT` on **remote D1** with the 20k-open / one-year seed (ADR 0024's benchmark catalog). Record the duration against the 30 s limit, and `meta.rows_read` / `rows_written`.
2. D1 supports `WITHOUT ROWID` tables and window functions (`ROW_NUMBER() OVER`), needed for a top-K cap. Window functions are not in D1's docs.
3. `Intl` `it-IT` number and date formatting with `timeZone: 'Europe/Rome'` in the deployed Worker.
4. RemoteOK's API really is capped at about 100 recent jobs: compare two days' dumps. If so, change its close rule in ADR 0016.
5. WWR per-category feed sizes, compared with the 7-run absence window in ADR 0019 (the full-stack feed held 319 items).
6. Himalayas `pubDate` behaviour: how often an open job's `pubDate` changes over a week (last updated, not published).

## Sources

- [S1] npm registry, `latest` metadata and publish times for `recharts`, `@visx/*`, `@observablehq/plot`, `@nivo/*`, `d3-scale`, `d3-shape`, `chart.js`, `react-chartjs-2`, `@mui/x-charts`, `echarts`, fetched 2026-12-23: https://registry.npmjs.org/recharts (and `/<name>/latest` for each)
- [S2] Himalayas remote jobs API docs (`pubDate` "last updated", `expiryDate`, salary fields, seniority and employmentType enums, rate limits): https://himalayas.app/docs/remote-jobs-api
- [S3] Himalayas terms, clauses 30, 30A, 46, 93 and 113: https://himalayas.app/terms
- [S4] Jobicy jobs API docs and fair-use terms (store/retain, derived outputs, 7-day window, absence ≠ closed, rate limits): https://jobicy.com/jobs-rss-feed
- [S5] Remotive API README (attribution, third parties, 24 h delay, salary field description): https://github.com/remotive-io/remote-jobs-api (`remotive.com/api-documentation` redirects there)
- [S6] Remotive live API legal notice, in the response body on 2026-12-23: https://remotive.com/api/remote-jobs
- [S7] RemoteOK live API legal notice (element 0), 2026-12-23: https://remoteok.com/api
- [S8] We Work Remotely public RSS feed page (fetched with curl and a generic UA): https://weworkremotely.com/remote-job-rss-feed
- [S9] We Work Remotely terms and conditions, "Updated December 23, 2026" (fetched with curl and a generic UA; WebFetch got 403): https://weworkremotely.com/terms-and-conditions
- [S10] Jooble REST API documentation (salary, updated, type fields; limits): https://jooblehelpcenter.freshdesk.com/en/support/solutions/articles/60001448238-rest-api-documentation
- [S11] Ashby public job posting API (`publishedAt`, `compensation`, `isListed`): https://developers.ashbyhq.com/docs/public-job-posting-api (as cited in research 11)
- [S12] Greenhouse Job Board API: https://docs.greenhouse.io/job-board.html
- [S13] Lever postings API: https://github.com/lever/postings-api
- [S14] Cloudflare D1 pricing (dateModified 2026-10-30): https://developers.cloudflare.com/d1/platform/pricing/
- [S15] Cloudflare D1 limits (10 GB, 30 s query/batch duration, 100 parameters, single-threaded throughput, batch semantics): https://developers.cloudflare.com/d1/platform/limits/
- [S16] Cloudflare Workflows limits (step CPU 30 s → 5 min, steps per instance, return size): https://developers.cloudflare.com/workflows/reference/limits/
- [S17] Cloudflare Workflows pricing (steps and storage billed since 2026-08-10): https://developers.cloudflare.com/workflows/reference/pricing/
- [S18] Cloudflare Workers limits (128 MB memory, CPU, subrequests): https://developers.cloudflare.com/workers/platform/limits/
- [S19] Workers web standards (`Intl`): https://developers.cloudflare.com/workers/runtime-apis/web-standards/ ; Workers local development (`wrangler dev` TZ=UTC to match production): https://developers.cloudflare.com/workers/local-development/
- [S20] D1 SQL statements (`PRAGMA table_list` `wr` column, FTS5/JSON/math extensions): https://developers.cloudflare.com/d1/sql-api/sql-statements/
- [S21] Recharts 3.0 migration guide ("in 3.0 it's true by default" for `accessibilityLayer`; state management rewritten): https://github.com/recharts/recharts/wiki/3.0-migration-guide
- [S22] Observable Plot docs, `document` option for server-side rendering: https://raw.githubusercontent.com/observablehq/plot/main/docs/features/plots.md
- [S23] Indeed Hiring Lab, "Full salary transparency in Europe is still a distant prospect" (7 May 2026; March 2026 shares; methodology): https://hiringlab.indeed.com/uk/blog/2026/05/07/full-salary-transparency-in-europe-is-still-a-distant-prospect/
- [S24] Press reports of Indeed's July 2026 figure (Italy 61%, UK 60%); **secondary**, the Hiring Lab July page wasn't reached: https://www.euronews.com/business/2026/09/08/eu-pay-transparency-are-job-ads-finally-getting-honest-about-salaries ; https://en.ilsole24ore.com/art/wage-transparency-italia-overtakes-france-and-germany-61-per-cent-of-job-adverts-state-the-salary-AJa57SPC
- [S25] D.Lgs. 7 maggio 2026, n. 96 (transposes Directive (EU) 2023/970; Gazzetta Ufficiale n. 125 of 1 June 2026; in force 7 June 2026; job adverts must state the starting salary or range). Read through legal press only; **the article text in the GU was not read**: https://www.ipsoa.it/documents/quotidiano/2026/06/03/trasparenza-retributiva-parita-nuove-regole-vigore-7-giugno ; https://www.ecnews.it/lavoro/rapporto-di-lavoro/gestione-del-rapporto/trasparenza-retributiva-e-accesso-al-lavoro-i-nuovi-obblighi-introdotti-dal-d-lgs-n-96-2026/ ; GU extract: https://www.dirittobancario.it/wp-content/uploads/2026/06/Decreto-legislativo-07-maggio-2026-n.-96-estratto-della-Gazzetta-Ufficiale.pdf
- [S26] ITJobsWatch, TypeScript skill page (metrics and column headers): https://www.itjobswatch.co.uk/jobs/uk/typescript.do
- [S27] Indeed Hiring Lab, Remote & Hybrid Job Tracker (methodology caveat; data portal): https://www.hiringlab.org/uk/blog/2023/06/28/remote-hybrid-job-tracker/ ; methodology PDF: https://www.hiringlab.org/wp-content/uploads/2023/06/Hybrid-Remote-Methodology.pdf
- [P1] PROBE, 2026-12-23, User-Agent `JobDashboard-research/1.0`, 38 files (21.7 MB) in `<scratch>\samples22`:
  - Himalayas `/jobs/api` (10 cursor pages), `/jobs/api/search?country=Italy` (5 pages), `?q=software engineer` (5 pages), all keyless;
  - Jobicy `/api/jobs?count=100` (5 pages) + `&geo=italy`;
  - Remotive `/api/remote-jobs` (one fetch);
  - RemoteOK `/api`;
  - WWR `remote-jobs.rss` and `categories/remote-full-stack-programming-jobs.rss`;
  - Ashby `satispay`, `mollie`, `qonto` with `includeCompensation=true`;
  - Lever EU `prima`;
  - Greenhouse `datadog`, `facile` with `content=true`.

  Analysis: `<scratch>\scripts22\analyze.py`, run with `python -I`.
- [P2] PROBE, 2026-12-23: synthetic one-year history in SQLite 3.50.4 (`<scratch>\scripts22\d1probe.py`) and the row-size comparison (`<scratch>\scripts22\rowsize.py`). These are local timings, not D1.
- [P3] PROBE, 2026-12-23, `<scratch>\bundle22`:
  - **Bundle size:** esbuild 0.28.2, `--minify --format=esm`, React external, gzip -9, measured on a minimal bar + line chart per library.
  - **Server render:** `react-dom/server` `renderToString` on Node 22.23.4.
  - **Plot without a DOM:** `Plot.plot` called in plain Node.
  - **Accessibility hooks:** grep of the installed package sources.
- [P4] PROBE, 2026-12-23: the `dataviz` skill's `validate_palette.js` run on `#17306B` (light, surface `#FFFFFF`) and `#A9BEF2` (dark, surface `#141D33`).
