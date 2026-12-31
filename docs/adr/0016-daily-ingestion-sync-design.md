# 0016. Daily ingestion: source adapters, linked dedup, guarded close detection

- Status: Accepted (source list amended by [0019](0019-additional-job-sources.md); retention, step order and backlog flag amended by [0025](0025-market-insights-catalogue-and-aggregation.md); 2026-12-25: fixtures hold no real posting text, per [Decide the final phased ticket breakdown](../planning/issues/35-final-phased-breakdown.md))
- Date: 2026-12-23

## Context

[0004](0004-ingest-worker-cron-workflow.md) fixed the mechanism: a separate `ingest` Worker, with a daily Cron that starts a Workflow. This record fixes what the Workflow does. Source facts come from [research 02](../planning/research/02-job-source-apis.md). Decided in [Decide job sources and the daily ingestion/sync design](../planning/issues/07-ingestion-and-sync.md).

## Decision

### Sources and scope
- **P1 sources:** Himalayas (free key), Jobicy, RemoteOK, and Jooble (it.jooble.org key). Remotive waits for written permission (2026-12-27, see Consequences), as Adzuna does. Further sources are researched separately; the owner wants more where they are legitimate.
- Every source is **one adapter module** behind a shared interface. Each adapter has:
  - a Zod schema for the raw item;
  - a mapper to `NormalizedPosting`;
  - its rate limits and paging;
  - its attribution (label, link field, `rel`), kept in `core/jobs/attribution.ts` so that `web` can show it ([0022](0022-module-boundaries-and-folder-layout.md), 2026-12-27).
- **Category allowlist** (config): software, data, DevOps, QA, design, product, IT support, security. Each source's own category field is mapped to it. RemoteOK's and We Work Remotely's can't be trusted (a marketing manager under "devops"), and iProgrammatori.it has none, so for these three the title decides (2026-12-27). Items outside the list are dropped before they are stored.

### Schedule and steps
- **One run a day at 03:17 UTC** (odd minute; Jobicy asks to avoid :00). The owner can also start a run by hand, from the admin page or a pnpm script. Manual is the only trigger in preview.
- **Sources are isolated and run in parallel.** Each source gets a chain of `step.do` steps, one per page. Each step retries 3 times with exponential backoff and honours `Retry-After`. A failing source never fails the others.
- Per-source run status is `ok`, `degraded` or `failed`.
- Raw responses are saved gzipped to a private R2 prefix, deleted after **14 days**. They allow re-processing a run and building fixtures.

### Per-source fetching
- **Himalayas:** fetched incrementally, newest first, stopping at the stored high-water mark (30-day backfill on the first run). Closure comes from `expiryDate` plus up to ~2,000 single-job 410 checks a day, oldest-checked first.
- **Jobicy:** full 7-day feed. Every open id that the feed left out is checked each run through the batch `/api/jobs/status` call (100 ids per call); one in the feed is open. An answer of `unknown` says nothing.
- **RemoteOK:** one request, which gives the newest 100 jobs: 4 or 5 days of them (2026-12-27, was "the single full dump").
- **Jooble:** a fixed, versioned set of ~14 IT/EN keyword queries:
  - sviluppatore software, software engineer, frontend, backend, full stack;
  - data engineer/analyst, devops/cloud, QA/tester, UX UI designer;
  - product manager, cybersecurity, sistemista/IT support, "smart working" sviluppatore.

  Each query covers location "Italia", up to 3 pages, so at most ~42 requests a day. A budget counter in D1 stops cleanly at 90 requests.

### Normalization
- An item that fails validation is skipped and counted. A source whose **invalid rate exceeds 20%** is marked `degraded` for that run.
- HTML descriptions are **sanitized to an allowlist** when stored.
- Location is stored as `work_mode` (remote / hybrid / onsite / unknown) plus `eligible_countries` (empty means worldwide). A rules table maps free-text locations such as "Worldwide", "Europe", "EMEA" and country names. The filters are:
  - **Remote**: any remote posting.
  - **Italy**: Italy-based jobs, plus remote jobs open to people in Italy (worldwide, EU, or Italy listed).
  - **Global**: everything. `unknown` shows here only.

### Dedup: link, don't merge
- `(source, source_id)` is unique. Source records are grouped under one canonical job by a deterministic fingerprint: normalized company + normalized title + location bucket, within 30 days of first being seen. The rules around it (2026-12-27) all prefer two rows to a wrong merge:
  - The location bucket is exact: the same set of countries for a remote job, the same city and country for another. A posting whose place isn't known, or only in part ("Austin, USA"), is never linked. A company board's adapter fills in the country only when it could read every place of a remote job, so a remote job in "Milan" is one in Italy, and one in "Milan; Lantern Bay" is never linked.
  - Two postings of the same source are never one job, even with the same title: a source lists different openings that way.
  - A posting that fits more than one job gets a job of its own.
  - A posting whose company, title or place changes leaves its job.
- The card shows the richest record: a full description beats a snippet, and a salary present wins. An open posting comes before a closed one, then one from the employer's own board before any other ([0019](0019-additional-job-sources.md)), and the one seen first breaks a tie (2026-12-27). It also lists "also on …" with every source credited. There is no fuzzy or AI matching in P1.

### Close detection
- A source record closes when:
  - **Explicit signal:** an expiry date has passed, Himalayas returns 410, or Jobicy's status call says `closed`.
  - **Absence:** missing from **7 consecutive `ok` runs** for RemoteOK, We Work Remotely, iProgrammatori.it and Jooble, whose feeds hold only a part of their jobs; **2** for a source that answers with its full list, such as a company board (2026-12-27: RemoteOK had 2, but its feed is a window of 100 jobs, and 14 of them had left it after two days). `degraded` and `failed` runs never count, so an outage cannot mass-close jobs. Himalayas and Jobicy use explicit signals only.
  - **Safety net:** not seen for **60 days**.
- **Doubtful answers are `degraded`** and close nothing by absence (2026-12-27): no items while at least 3 postings are open, or 1 for a company board ([0019](0019-additional-job-sources.md)); less than half the items of the largest of the last 7 runs, if that had at least 20, so a feed that stays small is doubted for a week and then believed; or a source that calls at least 10 postings closed, and more of them than open, unless it said so in the run before too.
- A record that reappears **reopens**, unless its expiry has passed: `closed_at` is cleared and `reopened_count` goes up.
- A canonical job is closed when all of its source records are closed.

### Display, attribution and re-publication
- **Closed jobs never appear in search or browse.** They feed aggregate insights only. The one exception: a job linked to the user's own application or saved list stays visible to that user, marked "Closed", with its source credit.
- Every card and detail view shows the source name and a link to the source's job page. RemoteOK's link is dofollow, as its terms ask, and so is We Work Remotely's. Apply uses the source's apply URL. The Data sources page (`/sources`) credits every source (2026-12-27, was a section of the About/Privacy page).
- The whole app sends **`X-Robots-Tag: noindex`**, with no JobPosting schema, RSS or public API.

### Retention
- Open postings are kept in full. **90 days after closing, the description is removed.** Metadata stays indefinitely (title, company, dates, salary, location, skills) for insights. A pruning step runs in the same Workflow, every night (2026-12-31, was weekly: a night that fails is caught up on by the next).
- **An open job is never pruned** (2026-12-31, [#17](https://github.com/AdrianPaval/jobdash/issues/17)). The 90 days count from the day the job closed, which is when the last of its postings did, so a closed posting keeps its text while another one is open. A posting that is listed again after its text went gets it back from the feed.
- `ingest_run` rows are kept 1 year. Raw R2 files expire at 14 days.
- **Amended by [0025](0025-market-insights-catalogue-and-aggregation.md):** each adapter has a `closedRetentionDays` setting (**Himalayas 100**, others unlimited). Pruning hard-deletes that source's closed postings first seen longer ago than that. A job left with no postings is handled the way purge-source handles it. Postings created in a source's first successful run are flagged `is_backlog`.

### Handoff to skill extraction
- `content_hash` covers title + description. A new posting, or one whose hash changed, gets `skills_status = pending`. A later Workflow step processes those (step order per [0025](0025-market-insights-catalogue-and-aggregation.md): sync → dictionary → market-stat aggregation → LLM batch → housekeeping); the method is set in [Decide the skill extraction and normalization approach](../planning/issues/08-skill-normalization.md). Fetch and normalization never call an AI model.

### Health and politeness
- **No push alerts.** An owner-only admin page shows the last 14 runs per source: status, counts and duration. Since 2026-12-30 it also shows the requests each source has used of its daily budget, and switches a source on or off. The budgets are in `core/sources/rules.ts`, because the web app can't import the adapters. Users see a "data may be stale" notice when a source has had no `ok` run in 48 h. A source that never had one isn't named: it has no data that could be stale (2026-12-27).
- Requests use a generic User-Agent `JobDashboard/1.0 (+<app URL>)` with no personal details.
- Every adapter is tested with recorded fixtures (happy path, malformed item, empty feed). The repo is public, so a fixture keeps the response's structure while company names, titles, descriptions and links are replaced with fictional ones ([0024](0024-testing-strategy.md)). Fingerprinting and close detection are pure functions with unit tests. Local development runs on fixtures only.

## Alternatives considered

- **Merge duplicates into one row.** Rejected: loses per-source attribution and close signals.
- **Ingest every category.** Rejected for now: fills D1, makes extraction cost more, and falls outside the tech-leaning taxonomy. Widening is a config change.
- **Close on the first absence.** Rejected: one partial outage would close live jobs.
- **Fuzzy or AI dedup.** Deferred: deterministic matching is testable and good enough to start with.

## Consequences

- **Built 2026-12-27** ([#6](https://github.com/AdrianPaval/jobdash/issues/6)):
  - Only production reads a live source. Every other environment reads the recorded fixtures.
  - One run at a time. A run still open after six hours counts as dead.
  - Reading a page and saving it are one step, because a step's result is limited to 1 MB.
  - Of Jobicy's "Product & Operations", only titles containing "product" are kept: the rest is outside the allowlist.
  - `eligible_countries` is null when the source doesn't say, which never counts as open to Italy. `[]` still means worldwide.
  - A remote job whose countries aren't known shows under Remote alone, and a job in Italy with an unknown work mode under Italy alone (2026-12-27, [#7](https://github.com/AdrianPaval/jobdash/issues/7)). Only a job with neither known needs both filters off.
  - The list shows the newest posting date first, not the newest first-seen date.

- Exact `NormalizedPosting` fields and table shapes are set in [Decide the core domain model and glossary](../planning/issues/09-domain-model.md).
- Jooble coverage depends on the query list. Measure it in the first weeks and tune the list.
- **Closing, dedup, RemoteOK and We Work Remotely, built 2026-12-27** ([#8](https://github.com/AdrianPaval/jobdash/issues/8)):
  - A run also closes the expired and the 60-day-old postings of the sources that it doesn't read, so the jobs of one that is switched off close in time.
  - An item that has already expired isn't stored when it is new.
  - A source that can't answer whether postings are still open ends as `failed`, though its jobs were saved.
  - RemoteOK ends each description with a word for applicants and a tag that holds the address of whoever asked for the feed. Both are cut before a posting is stored; only the private raw copy has them, for its 14 days.
  - On that day's feeds and the 660 jobs in production, 7 jobs of 1,130 postings were linked, all of them rightly. Another 15 pairs with the same company and title stayed apart, because their places differ.
- **Remotive isn't read** (2026-12-27, [#8](https://github.com/AdrianPaval/jobdash/issues/8)): its API page offers the API, but its Terms of Use forbid automated access without written permission and its robots.txt disallows `/api/*`.
- **Jobicy is built first, Remotive with the other sources in [#8](https://github.com/AdrianPaval/jobdash/issues/8)** (2026-12-27, decided by the owner in [#6](https://github.com/AdrianPaval/jobdash/issues/6)). Remotive's whole public feed held 11 jobs that day (13 on 22 December, 12 on 23 December), about 4 of them inside the category allowlist, the newest 9 days old. One page of Jobicy's feed held 100 jobs published in about 9 hours, 64 of them in the industries that map to the allowlist.
- **Jobicy's terms, read again on 2026-12-27:** credit Jobicy, link to its job page, and send Apply there too. Data may be kept, but closed jobs must leave the active list. Start at most one pass an hour, page after page, and not at minute 00: a run leaves Jobicy out while its last pass is less than an hour old, whoever starts it. Leaving the 7-day feed doesn't mean closed.
