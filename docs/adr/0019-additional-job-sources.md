# 0019. Additional job sources: WWR RSS, iProgrammatori.it, ATS company boards, permission-gated Adzuna and 4dayweek

- Status: Accepted (purge by source extended by [0029](0029-application-tracker.md): `external_closed_on`; company boards built and changed 2026-12-27, Workable and Recruitee added 2026-12-28, see Consequences; 2026-12-25: the Adzuna and 4dayweek adapters are built only once permission is recorded, per [Decide the final phased ticket breakdown](../planning/issues/35-final-phased-breakdown.md))
- Date: 2026-12-23
- Amends: [0016](0016-daily-ingestion-sync-design.md) (source list), [0018](0018-core-data-model.md) (`source` table)

## Context

[0016](0016-daily-ingestion-sync-design.md) set the P1 starter sources and the adapter model. The owner wants more legitimate sources, especially for Italian on-site and hybrid jobs, which the remote boards miss. Source facts come from [research 11](../planning/research/11-additional-sources.md). Decided in [Decide additional job sources beyond the starter set](../planning/issues/12-decide-additional-sources.md).

## Decision

### Phasing

| Phase | Source | Gate |
|---|---|---|
| P1 | We Work Remotely RSS | none |
| P1 | iProgrammatori.it, feed for aggregators (added 2026-12-27) | none |
| P1 | ATS boards: Ashby, Greenhouse, Lever (incl. `api.eu.lever.co`) | none |
| P2 | ATS boards: Workable, Recruitee | none |
| No phase | ATS boards: SmartRecruiters (2026-12-28, was P2) | written permission recorded |
| No phase | ATS boards: Personio (2026-12-28, was P2) | the owner wants a company that uses it, and has read its terms |
| No phase | 4dayweek.io v2 | written permission recorded |
| No phase | Adzuna `it` | written permission recorded |

### We Work Remotely (RSS)
- One adapter, **6 category feeds** a run: full-stack, back-end and front-end programming, DevOps/sysadmin, design, product (`https://weworkremotely.com/categories/<name>.rss`). Customer support stays off (not IT support). General programming is left out: its 25 jobs were all in the other feeds, there with an expiry (2026-12-27, was 7 feeds). An empty or cut-off feed fails the page.
- A job whose `country` is filled in is in that country, though its `region` always says "Anywhere in the World" (67 of 662 jobs on 2026-12-27). "Anywhere" is trusted when there is no country.
- Close on `expires_at`. Absence fallback: **7** consecutive `ok` runs, like Jooble, because a job can be taken down before it expires (2026-12-27: the feeds aren't cut at 100 items, the longest had 273).
- Attribution: "We Work Remotely", linking to the item's page, as the feed page asks. We use the `guid`, which is that link without the feed's tracking parameters.

### iProgrammatori.it (added 2026-12-27, [#50](https://github.com/AdrianPaval/jobdash/issues/50))
- **Permission:** its [feed page](https://www.iprogrammatori.it/rss/feedrss.aspx) says that its feeds may be put on other websites, and offers one "per gli Aggregatori/Crawler" on the condition that the source is named. Section 16 of its terms forbids copying its contents "dove non diversamente ed esplicitamente indicato". The owner read both and decided that the feed page is such an indication. The terms don't mention the feed, so it isn't a written permission: if it changes, we stop.
- **Limits:** only `rss/offerte-lavoro-crawler.xml`, one request a day (four tries at most), never the site's pages. "iProgrammatori.it" is named and linked on every job, without its logo. It sends the feed as `text/xml` and answers 406 to a request that accepts only RSS.
- **Place:** the feed's city is an Italian province, or "Smart Working", which is remote in Italy. A place that isn't a province counts as invalid, because it could be abroad. There is no field for the work mode: it is unknown, unless the title says "ibrido", "in presenza" or "remoto", or the same in English. Some "Smart Working" jobs ask for a few days on site in their text, and are shown as remote all the same.
- **Title rule:** also "sviluppatore", "programmatore" (but not of machines or of production), "sistemista", "tester", "test analyst" and "test manager", for every source. Functional and business analysts, project managers and SAP consultants stay out. On 2026-12-27 it kept 234 of 330 jobs.
- **Close detection:** 7 consecutive `ok` runs without it. The feed has only a part of the site's jobs, and no expiry. An empty or cut-off feed fails the page.

### ATS company boards (one adapter family)
- One module per ATS behind the shared adapter interface.
- **Each board is its own source**: one `source` row per `(ats, slug)`, keyed like `ashby:satispay`. ADR 0018's `source` table gains an **`adapter`** column (`ashby`, `greenhouse`, `lever`, …). Run status, absence counting and the on/off switch are per board, so one broken slug fails alone. The admin page groups boards under their ATS.
- **Company list:** a versioned config file in the repo, `(ats, slug, display_name, host_region, added_at)`, capped at about 100 boards. **Only the owner** adds boards, by commit, after a pnpm validation script does one GET and checks the company name and job count (catches slug collisions such as Workable `prima`). No suggestion form for invited users. `source` rows are synced from the config at the start of every run; a board removed from config gets `removed_at` and its open postings close at that run, with the reason `stale`: we stopped looking, and the employer closed nothing ([0025](0025-market-insights-catalogue-and-aggregation.md)). `enabled` stays the owner's own switch, so a board that is put back starts again (2026-12-27, was `enabled = 0`). **A list with no board at all, or one that can't be read, removes nothing.**
- **P1 seed:** Satispay, Mollie, Qonto, Docebo (Ashby); Prima (Lever EU); Datadog (Greenhouse). Facile.it is left out (2026-12-27): the Greenhouse board `facile` belongs to a clinic in California.
- **P2 boards (2026-12-28):** Moneyfarm, Trustfull, Webranking (Workable); Mia-Platform (Recruitee). iGenius (Workable) and Claranet Italia (Recruitee) are left out: their boards answered with no jobs, so nothing shows that they are still in use.
- **Filter:** keep a job only if it is in the **category allowlist** (the title first, and the team or department only when the title says nothing; 2026-12-27, was the other way round, but companies file business developers and talent partners under "Tech" too) **and** Italy-eligible: any of its places is in Italy, in any work mode, or it is remote and open to Italy, the EU or the world. Of several places, the Italian one gives the city and country, and the location text keeps them all. "Remote" alone doesn't say from where, so it isn't kept. Location is mapped from structured fields where there are any (country codes, `workplaceType`, `remote`/`hybrid`). Greenhouse has only a text, and Lever names no country for a second place: those go through the free-text rules table and a short list of Italian cities (2026-12-27).
- **Close detection:** absence from **2** consecutive `ok` runs of the board (each response is the full board). Explicit extras: skip Ashby `isListed=false`; Recruitee `close_at` maps to `expires_at`; SmartRecruiters `active=false` closes.
- **Empty-board guard:** a board that returns **0 jobs while it has any open posting** is marked `degraded`, so a renamed slug cannot mass-close (2026-12-27, was 3 or more: most of our boards keep only a few jobs). A real freeze still closes through the 60-day safety net or by removing the board. A board whose slug now belongs to another company fails (`wrong_company`): Greenhouse names the company on each job, and on Ashby and Lever most descriptions have to, as a whole word with its capitals: "Prima" is a common word too. A company's own name was in all of its descriptions and in none of the others' (280 jobs, 2026-12-27).
- **Per-ATS fetching:** Ashby `?includeCompensation=true`; Greenhouse `?content=true`; Lever `?mode=json`, which without a limit answers with every job (2026-12-27); Workable via the documented `www.workable.com/api/accounts/{x}?details=true` URL following its redirect; SmartRecruiters list plus one single-posting call per **new** job only; Personio XML.
- **Attribution:** "**<Company> · via <ATS>**", linking to the employer's hosted job page; Apply uses the ATS apply URL. No dofollow, no logo. The Data sources page lists the ATSs. In dedup an open ATS posting is always the representative posting, before any feed's, even one with a salary (2026-12-27, was "usually").

### Permission-gated sources
- The adapter registry marks Adzuna and 4dayweek `requiresPermission: true` and points to `docs/source-permissions/<source>.md` (date, who, what was granted). Until that record exists the ingest Worker refuses to enable the source: `source.enabled` stays 0 and the admin toggle is disabled. (Built 2026-12-30, [#17](https://github.com/AdrianPaval/jobdash/issues/17): the mark is in `core/sources/rules.ts`, not in the adapter, because the owner's page shows it too. `startRun` leaves such a source out whatever its row says, since a new row starts switched on. Remotive is one of them, [0016](0016-daily-ingestion-sync-design.md). A test checks that every record named there exists.) **Each adapter is built only once its record exists** (2026-12-25; this record first had both built in P2 regardless). One that can't run can't be tested on real responses and may never be used. Each has its own ticket outside the phases.
- **4dayweek.io v2:** `GET /api/v2/jobs` with `country=IT` per allowlist category (engineering, design, product, data, …) plus one query for remote jobs open to the EU; paged 100 at a time until `has_more` is false; well under 60 requests/min, honours `Retry-After`. Close on `expires_at`, absence fallback 2 runs. Attribution "4dayweek.io" linking to the job page. Permission: [Ask 4dayweek for written permission](../planning/issues/16-4dayweek-permission.md).
- **Adzuna `it`:** reuses Jooble's versioned set of ~14 IT/EN queries on `/v1/api/jobs/it/search/{page}`, ≤3 pages each, with a D1 budget counter set from the account's limits. Absence window **7** runs (search results are weak evidence). Snippets only, so it rarely becomes the representative posting. **Predicted salaries (`salary_is_predicted`) are not stored as salary.** Each displayed Adzuna job shows the linked "Adzuna" label at ≥116×23 px. Day-one check: the `it` country code works. Permission: [Ask Adzuna for written permission](../planning/issues/13-adzuna-permission.md).

### Purge by source
An owner-only **"Purge source"** action, available for every source (required for revocable licences: 4dayweek asks for deletion within 30 days):
1. disable the source;
2. delete all its postings, their descriptions and its raw R2 files;
3. recompute the representative posting of every affected job;
4. delete jobs left with no postings, **except** jobs tied to a user's application or saved list: their title, company and URL are copied into the application's `external_*` fields (with the day the job closed, if it had, in `external_closed_on`, [0029](0029-application-tracker.md)) and `job_id` is cleared, so users keep their tracking data.

Market stats already computed stay as aggregate numbers.

**Built 2026-12-30** ([#17](https://github.com/AdrianPaval/jobdash/issues/17)):
- The owner types the source's name, and needs a sign-in from the last 15 minutes. That switches the source off and sets `source.purge_requested_at`. The ingest Workflow does the rest (`{ kind: "purge" }`).
- It deletes 100 postings at a time. Each part is one batch that also takes care of the jobs, the saved jobs and the search index, so a purge can stop after any of them. The mark goes last. **Every run ends with the purges that are still marked**, which finishes one that stopped halfway.
- **Never beside a run.** A purge does nothing while a run is going: that run does it at its end. After each part, no run starts for 10 minutes or until the purge is done (`source.purge_worked_at`), and a run that finds one waits up to 15 minutes.
- A purged source can't be switched on before the purge is done. After it, it starts as a new source does: what it lists then is backlog ([0025](0025-market-insights-catalogue-and-aggregation.md)).
- The skills of a job that is now shown from another source are read again. Companies that nothing uses any more are deleted. Run rows stay: they hold counts only.
- D1's Time Travel can still restore the deleted rows for 30 days. Nothing can shorten that.

## Alternatives considered

- **One source per ATS plus an `ats_board` table.** Rejected: more schema, and absence counting would need a second path.
- **Users suggest companies through a form.** Rejected: guests are mostly recruiters, and it adds moderation for little gain.
- **Keep every job on an ATS board.** Rejected: global boards (e.g. Datadog, 390 jobs) would flood D1 with off-target jobs.
- **Not adopted, revisit later:** Hacker News API (unstructured "Who is hiring" comments would need AI parsing in fetch), Working Nomads (terms forbid a competing product), NoDesk (no licence for commercial use, no explicit feed permission), Landing.jobs (undocumented, no Italy jobs).
- **Rejected:** InfoJobs Italia (closed), StepStone/Monster (write-only partner feeds), Welcome to the Jungle (no API; only scraping), Talent.io (wound down), EURES and BA Jobsuche (no official API), Jobgether (Cloudflare challenge, no terms), Remote.co / JustRemote / EU Remote Jobs (no API or unreachable), France Travail (France-only, licence contract), resold "jobs data" APIs (scraped data).

## Consequences

- The ATS family and iProgrammatori.it are the main Italy on-site/hybrid sources (57 and 234 jobs kept on 2026-12-27, most of the latter with an unknown work mode). The ATS family's coverage depends on the company list. Grow it by hand and measure it in the first weeks.
- None of the ATSs publishes terms for its public board API; crediting the employer is an inference, not a stated permission.
- **Permission for the P1 boards, checked 2026-12-27:** Lever's [README](https://github.com/lever/postings-api) says that published postings are "publicly viewable" and "may be scraped by third parties". **Ashby and Greenhouse neither allow nor forbid it:** the owner decided to read them, with one request per board a day. That is the owner's decision, not a stated permission. Ask the owner again for every new ATS.
- **Permission for the P2 boards, checked 2026-12-28:**
  - **Workable and Recruitee:** both document the address we read ([Workable](https://help.workable.com/hc/en-us/articles/115012771647), [Recruitee](https://docs.recruitee.com/reference/offers)), it needs no key, and robots.txt allows it. Neither says anything about third parties. The owner decided to read them, with one request per board a day: again a decision, not a stated permission.
  - **SmartRecruiters:** the robots.txt of `api.smartrecruiters.com` allows LinkedIn's crawler only and bars every other one, so we don't read it without written permission.
  - **Personio:** it documents a public XML feed, but its terms couldn't be read that day (429), and no company on the list needs it.
- **Company boards built 2026-12-27** ([#9](https://github.com/AdrianPaval/jobdash/issues/9)):
  - The six boards pass the validation script. On that day's answers they keep 57 of 655 jobs: Satispay 20, Prima 26, Mollie 6, Qonto 3, Docebo 2, Datadog 0. None of them was on a feed too.
  - The boards of one ATS are read one after another, and the ATSs side by side. A board is read once in 20 hours at most, whoever starts the run, and tried four times at most, but only once when it belongs to another company.
  - `config/companies.ts` counts in production only. Everywhere else a run reads recorded boards of the fictional companies in `config/fictional-companies.ts`, so that no invented job stands under a real name.
  - Each line also has the company's `domain`: `pnpm check:fixtures` fails in CI when a fixture contains a listed name, slug or domain.
  - A renamed slug is a new source. Its postings join the old one's jobs through the fingerprint while those are under 30 days old, and are new jobs after that.
  - A place that can't be read counts as an invalid item, so a board that changes its format becomes `degraded`. Below that share, a run with any invalid item counts no absence for that board: the job is still there, and we can't tell which one it was.
  - A board that shrinks by less than half isn't doubted, as for any source ([0016](0016-daily-ingestion-sync-design.md)): the missing jobs close after two `ok` runs, and reopen if they come back. A stricter rule would delay real closings too. Greenhouse states its total, so there a cut-off answer fails.
- **Workable and Recruitee built 2026-12-28** ([#18](https://github.com/AdrianPaval/jobdash/issues/18)):
  - The four boards pass the validation script. On that day's answers they keep 11 of 26 jobs: Moneyfarm 4, Mia-Platform 3, Trustfull 2, Webranking 2.
  - Workable lists a job once for each of its cities, with the same `shortcode`: we make it one job with every city. It says whether a job is remote, but not whether it is hybrid, so any other job has an unknown work mode. A place that the employer hides is left out.
  - Recruitee says remote, hybrid and on site apart, and a job can be more than one: remote counts before hybrid, and hybrid before on site.
  - Both say whose board it is, Workable once and Recruitee on every job, so another company's board fails (`wrong_company`).
- Checked first in the ticket that needs them: WWR feeds load with the generic User-Agent ([#8](https://github.com/AdrianPaval/jobdash/issues/8)), and every P1 seed board passes the validation script ([#9](https://github.com/AdrianPaval/jobdash/issues/9); all but `facile` did, 2026-12-27).
- `source_run` grows to roughly 100 rows a run with a full company list (about 36k a year), within the 1-year retention.
