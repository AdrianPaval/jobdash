Type: research
Status: resolved
Assignee: claude (research subagent, 2026-12-23)
Blocked by:
Map: ../map.md

# Research: data, terms, D1 limits and charting for market insights

## Question
Findings: [research/22-market-insights-data.md](../research/22-market-insights-data.md)

Before choosing what goes in the market insights catalogue ([Decide the market insights catalogue and aggregation](23-market-insights-catalogue.md)), what do current primary sources and live samples say about what the data can support?

Look at:
- **What the P1 sources provide** (Himalayas, Jobicy, Remotive, RemoteOK, Jooble, WWR RSS, Ashby/Greenhouse/Lever boards from the seed company list, per ADR 0016/0019):
  - **Salary:** the share of postings with a salary, and the share with a *parseable* one, from a live sample per source. Split tech-category vs all, and Italy vs remote. Note formats (min/max, currency, period, free text), and how reliably ADR 0018's `salary_annual_eur_min/max` can be filled.
  - **Dates:** how trustworthy `posted_at` is per source (reposts, refreshed dates, Remotive's 24h delay), and which sources give an explicit expiry or close signal. Time-to-close only means anything where these hold.
  - **Other dimensions:** seniority, employment type, work mode, eligible countries, company size or industry. Is any one present often enough to slice by?
- **Terms:** do any P1 source terms limit showing **aggregated or derived statistics**, including ones computed from closed postings? Research 02 says to keep closed postings as internal history and statistics only, which is an interpretation. Is attribution needed on charts?
- **D1 limits for a daily aggregation step** inside the ingest Workflow (ADR 0004/0016). Volume: about 20k open jobs, closed jobs accumulating indefinitely, roughly 10–20 skills per job.
  - Rows-read and rows-written pricing and the included quotas on Workers Paid, and what a full daily recompute vs an incremental one would cost per month.
  - Per-query time and memory limits and the Workflow step CPU and duration limits.
  - Writing a few thousand `market_stat` rows a day through ADR 0003's 100-parameter chunks and `batch()`.
  - How large `market_stat` grows over a year or two in long format (ADR 0018), against D1's database size limit.
- **Charting on this stack:** libraries that work with React 19 / Next.js 16 on OpenNext (server-rendered or client-only), weighed on bundle size, accessibility (keyboard, screen-reader data tables, no colour-only encoding per DESIGN.md), dark theme and EN/IT number and date formatting. Candidates: Recharts, visx, Observable Plot, Nivo, hand-rolled SVG. The `dataviz` skill's guidance applies.
- **Comparable products:** what public job-market dashboards show (e.g. skill demand trends, remote share, salary bands by role and country), as a sanity check on which metrics people actually find useful.

For each: what works today, limits, gaps, and links. Output: findings in `research/22-market-insights-data.md`. It blocks [Decide the market insights catalogue and aggregation](23-market-insights-catalogue.md).

## Answer

- **Salary coverage is uneven (PROBE, 2026-12-23, about 1,800 postings).** Structured, parseable salary: Jobicy 57%, Himalayas 37%, Lever/Prima 85% (**100% of its Italian jobs**). RemoteOK has numbers on 18% but no currency or period field. Remotive, WWR and Greenhouse carry free text only (Greenhouse/Datadog: US 100%, non-US 16%). Ashby's `compensation` field is empty, but Satispay writes an annual gross range, in English or Italian, in 36 of its 55 Italian descriptions. Italy-eligible *remote* tech jobs rarely have a salary (Himalayas 12%, Jobicy 19%), and those that do are mostly in USD.
- **Italy's D.Lgs. 96/2026** (in force since 7 June 2026) requires the starting salary or range in the advert. Indeed measured Italian postings with a salary at 36% in March 2026 and 61% in July (the July figure is from press reports). Italy-based salaries will keep growing, but in Ashby and WWR they arrive as description text, so a versioned EN/IT description parser is needed to fill `salary_annual_eur_*`. "Italy-based (EUR)" and "remote open to Italy (USD)" are two different markets.
- **Dates:** Himalayas `pubDate` is *last updated* (200/200 browse items dated today), and Ashby `publishedAt` is the last publish. WWR renewals keep 2023–2024 pubDates. Expiry dates are mechanical: Himalayas pub+60 days, Jobicy and WWR pub+30 days. Use our own `first_seen_at` for every trend, with a warm-up past the day-one backlog. Compute time-to-close only from employer-driven closes: ATS full-board absence, Himalayas 410, Jobicy `closed`.
- **Surprise:** RemoteOK's API returned only the newest 100 jobs (all ≤5.1 days old), so ADR 0016's 2-run absence rule would close live jobs. WWR's full-stack feed held 319 items, not 100. Remotive's whole public feed held 12 jobs. Repeated company + title within one feed (Greenhouse 106/388, Lever 32/87) means multi-location requisitions inflate demand counts.
- **Dimensions:** seniority only on Himalayas (100%, enum) and Jobicy (80%), so elsewhere it comes from the classifier. Employment type is nearly universal, with different vocabularies. Work mode is meaningful only on ATS boards (Lever 100%, Ashby 72%, Greenhouse 0%). **No source gives company size or company industry.** "Italy" scope is dominated by Himalayas' about 5,100 remote-open-to-Italy jobs; Italian on-site figures reflect the hand-picked ATS list.
- **Terms:** no P1 source restricts aggregate statistics, and none requires attribution on charts; every clause concerns displayed listings. A source line under the charts is good practice. Jobicy explicitly allows retention and derived outputs with no time limit. **Himalayas is the tension**: *"remove jobs once they expire"* and *"must not collect or republish data in bulk"*. Keeping its closed rows for the 90-day pool is an interpretation. Metrics frozen into `market_stat` while jobs are open are the safe path. Jooble's ToS remains unverified.
- **D1 costs:** reads are not the constraint (25B/month included). A full daily recompute of ADR 0020's metrics over a 90-day pool of about 82k jobs and 1.2M `job_skill` rows reads about 4–5M rows a day, under 1% of the allowance. Each `INSERT … SELECT` took 3–5 s per scope in local SQLite, with no bound parameters, so the 100-parameter chunking is moot. A `batch([DELETE day, INSERT … SELECT])` makes a rerun idempotent. Limits: 30 s per query or batch, D1 is single-threaded, step CPU 30 s by default (I/O doesn't count). Workflow steps have been billed since 2026-08-10 (500k/month included).
- **The binding cost is `market_stat` size.** Storing every role × skill × scope came to 467k rows a day in the probe: about 28M writes a month (56% of 50M) and about 14 GB a year at 84–90 B/row, past D1's 10 GB per database. With the top 50 skills per role × scope it is about 18k rows a day, about 1.1M writes a month and about 0.55 GB a year (0.17 GB with `WITHOUT ROWID` and integer codes, 25 B/row).
- **Charts:**
  - **Recharts 3.11.3:** 135 KB gz. It renders an empty `div` on the server and draws only after hydration. Keyboard `accessibilityLayer` is on by default.
  - **visx 4.0.0** (24 KB gz) and **hand-rolled SVG** + d3-scale/shape (15 KB gz) render full SVG in Server Components, with accessibility built by hand.
  - **Observable Plot 0.6.19:** throws without a DOM `document`.
  - **Nivo 0.99.0:** server renders at fixed sizes, but no release since May 2025.
  - Workers' `Intl` runs in UTC, so pass `timeZone: 'Europe/Rome'` explicitly.
  - DESIGN.md has no chart palette: ink blue fails the dataviz lightness band, and yellow, vermilion and green are reserved.
- **Comparable products** (ITJobsWatch, Indeed Hiring Lab) show skill rank and "% of ads citing" with year-on-year change, salary percentiles next to "number of salaries quoted", co-occurring skills, location splits, a remote/hybrid share and a pay-transparency share. They use 6-month windows against the same period last year.
- **Implications for the catalogue:**
  - Salary bands by role family only, at n ≥ 30, split Italy-based from remote-open-to-Italy, showing salaries quoted.
  - Trends on `first_seen_at` after a warm-up of at least 30 days.
  - Time-to-close limited to employer-driven closes, excluding RemoteOK, Jooble and Remotive.
  - No company size or industry slices.
  - Dedup multi-location requisitions for demand.
  - Full recompute via `INSERT … SELECT` per metric × scope in an idempotent batch.
  - Cap stored role × skill rows (top K or a sample floor), downsample old daily rows, and consider `WITHOUT ROWID` + integer codes.
  - Decide Himalayas' closed rows, or ask.
  - SVG rendered on the server with a table view per chart, after a validated chart palette is added to DESIGN.md.
