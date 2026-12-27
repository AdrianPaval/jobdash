# 0019. Additional job sources: WWR RSS, ATS company boards, permission-gated Adzuna and 4dayweek

- Status: Accepted (purge by source extended by [0029](0029-application-tracker.md): `external_closed_on`; 2026-12-25: the Adzuna and 4dayweek adapters are built only once permission is recorded, per [Decide the final phased ticket breakdown](../planning/issues/35-final-phased-breakdown.md))
- Date: 2026-12-23
- Amends: [0016](0016-daily-ingestion-sync-design.md) (source list), [0018](0018-core-data-model.md) (`source` table)

## Context

[0016](0016-daily-ingestion-sync-design.md) set the P1 starter sources and the adapter model. The owner wants more legitimate sources, especially for Italian on-site and hybrid jobs, which the remote boards miss. Source facts come from [research 11](../planning/research/11-additional-sources.md). Decided in [Decide additional job sources beyond the starter set](../planning/issues/12-decide-additional-sources.md).

## Decision

### Phasing

| Phase | Source | Gate |
|---|---|---|
| P1 | We Work Remotely RSS | none |
| P1 | ATS boards: Ashby, Greenhouse, Lever (incl. `api.eu.lever.co`) | none |
| P2 | ATS boards: Workable, SmartRecruiters, Recruitee, Personio | none |
| No phase | 4dayweek.io v2 | written permission recorded |
| No phase | Adzuna `it` | written permission recorded |

### We Work Remotely (RSS)
- One adapter, **6 category feeds** a run: full-stack, back-end and front-end programming, DevOps/sysadmin, design, product (`https://weworkremotely.com/categories/<name>.rss`). Customer support stays off (not IT support). General programming is left out: its 25 jobs were all in the other feeds, there with an expiry (2026-12-27, was 7 feeds). An empty or cut-off feed fails the page.
- A job whose `country` is filled in is in that country, though its `region` always says "Anywhere in the World" (67 of 662 jobs on 2026-12-27). "Anywhere" is trusted when there is no country.
- Close on `expires_at`. Absence fallback: **7** consecutive `ok` runs, like Jooble, because a job can be taken down before it expires (2026-12-27: the feeds aren't cut at 100 items, the longest had 273).
- Attribution: "We Work Remotely", linking to the item's page, as the feed page asks. We use the `guid`, which is that link without the feed's tracking parameters.

### ATS company boards (one adapter family)
- One module per ATS behind the shared adapter interface.
- **Each board is its own source**: one `source` row per `(ats, slug)`, keyed like `ashby:satispay`. ADR 0018's `source` table gains an **`adapter`** column (`ashby`, `greenhouse`, `lever`, …). Run status, absence counting and the on/off switch are per board, so one broken slug fails alone. The admin page groups boards under their ATS.
- **Company list:** a versioned config file in the repo, `(ats, slug, display_name, host_region, added_at)`, capped at about 100 boards. **Only the owner** adds boards, by commit, after a pnpm validation script does one GET and checks the company name and job count (catches slug collisions such as Workable `prima`). No suggestion form for invited users. `source` rows are synced from the config at the start of every run; a board removed from config becomes `enabled = 0` and its open postings close.
- **P1 seed:** Satispay, Mollie, Qonto, Docebo (Ashby); Prima (Lever EU); Facile.it, Datadog (Greenhouse). Moneyfarm (Workable) joins in P2.
- **Filter:** keep a job only if it is in the **category allowlist** (ATS department/team/function first, title-keyword fallback, since department names are free text) **and** Italy-eligible (Italy-based, or remote open to Italy, the EU or worldwide). Location is mapped from structured fields (country codes, `workplaceType`, `remote`/`hybrid`) rather than the free-text rules table.
- **Close detection:** absence from **2** consecutive `ok` runs of the board (each response is the full board). Explicit extras: skip Ashby `isListed=false`; Recruitee `close_at` maps to `expires_at`; SmartRecruiters `active=false` closes.
- **Empty-board guard:** a board that returns **0 jobs while it has ≥3 open postings** is marked `degraded`, so a renamed slug cannot mass-close. A real freeze still closes through the 60-day safety net or by removing the board.
- **Per-ATS fetching:** Ashby `?includeCompensation=true`; Greenhouse `?content=true`; Lever `?mode=json` with `skip`/`limit`; Workable via the documented `www.workable.com/api/accounts/{x}?details=true` URL following its redirect; SmartRecruiters list plus one single-posting call per **new** job only; Personio XML.
- **Attribution:** "**<Company> · via <ATS>**", linking to the employer's hosted job page; Apply uses the ATS apply URL. No dofollow, no logo. The Data sources page lists the ATSs. In dedup the ATS posting usually becomes the representative posting (full description, structured location), with no change to ADR 0016.

### Permission-gated sources
- The adapter registry marks Adzuna and 4dayweek `requiresPermission: true` and points to `docs/source-permissions/<source>.md` (date, who, what was granted). Until that record exists the ingest Worker refuses to enable the source: `source.enabled` stays 0 and the admin toggle is disabled. **Each adapter is built only once its record exists** (2026-12-25; this record first had both built in P2 regardless). One that can't run can't be tested on real responses and may never be used. Each has its own ticket outside the phases.
- **4dayweek.io v2:** `GET /api/v2/jobs` with `country=IT` per allowlist category (engineering, design, product, data, …) plus one query for remote jobs open to the EU; paged 100 at a time until `has_more` is false; well under 60 requests/min, honours `Retry-After`. Close on `expires_at`, absence fallback 2 runs. Attribution "4dayweek.io" linking to the job page. Permission: [Ask 4dayweek for written permission](../planning/issues/16-4dayweek-permission.md).
- **Adzuna `it`:** reuses Jooble's versioned set of ~14 IT/EN queries on `/v1/api/jobs/it/search/{page}`, ≤3 pages each, with a D1 budget counter set from the account's limits. Absence window **7** runs (search results are weak evidence). Snippets only, so it rarely becomes the representative posting. **Predicted salaries (`salary_is_predicted`) are not stored as salary.** Each displayed Adzuna job shows the linked "Adzuna" label at ≥116×23 px. Day-one check: the `it` country code works. Permission: [Ask Adzuna for written permission](../planning/issues/13-adzuna-permission.md).

### Purge by source
An owner-only **"Purge source"** action, available for every source (required for revocable licences: 4dayweek asks for deletion within 30 days):
1. disable the source;
2. delete all its postings, their descriptions and its raw R2 files;
3. recompute the representative posting of every affected job;
4. delete jobs left with no postings, **except** jobs tied to a user's application or saved list: their title, company and URL are copied into the application's `external_*` fields (with the day the job closed, if it had, in `external_closed_on`, [0029](0029-application-tracker.md)) and `job_id` is cleared, so users keep their tracking data.

Market stats already computed stay as aggregate numbers.

## Alternatives considered

- **One source per ATS plus an `ats_board` table.** Rejected: more schema, and absence counting would need a second path.
- **Users suggest companies through a form.** Rejected: guests are mostly recruiters, and it adds moderation for little gain.
- **Keep every job on an ATS board.** Rejected: global boards (e.g. Datadog, 390 jobs) would flood D1 with off-target jobs.
- **Not adopted, revisit later:** Hacker News API (unstructured "Who is hiring" comments would need AI parsing in fetch), Working Nomads (terms forbid a competing product), NoDesk (no licence for commercial use, no explicit feed permission), Landing.jobs (undocumented, no Italy jobs).
- **Rejected:** InfoJobs Italia (closed), StepStone/Monster (write-only partner feeds), Welcome to the Jungle (no API; only scraping), Talent.io (wound down), EURES and BA Jobsuche (no official API), Jobgether (Cloudflare challenge, no terms), Remote.co / JustRemote / EU Remote Jobs (no API or unreachable), France Travail (France-only, licence contract), resold "jobs data" APIs (scraped data).

## Consequences

- The ATS family is the main Italy on-site/hybrid source; its coverage depends on the company list. Grow it by hand and measure it in the first weeks.
- None of the ATSs publishes terms for its public board API; crediting the employer is an inference, not a stated permission.
- Checked first in the ticket that needs them: WWR feeds load with the generic User-Agent ([#8](https://github.com/AdrianPaval/jobdash/issues/8)), and every P1 seed board passes the validation script ([#9](https://github.com/AdrianPaval/jobdash/issues/9)).
- `source_run` grows to roughly 100 rows a run with a full company list (about 36k a year), within the 1-year retention.
