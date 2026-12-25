# Research: additional official job sources beyond the starter set

Researched 2026-12-23 against each provider's own docs, terms pages and live API responses. It builds on [research 02](02-job-source-apis.md) and does not repeat it. Every claim cites a source in the Sources list at the end, e.g. [S1]. Anything marked **UNVERIFIED** could not be confirmed from a primary source; the reason is given. Sources are ranked against the P1 adapter model in [ADR 0016](../../adr/0016-daily-ingestion-sync-design.md): one adapter per source, daily batch run, stored descriptions, attribution on every card, close detection by explicit signal or by absence from 2 consecutive `ok` runs.

## Summary

- **We Work Remotely is now cleared.** Its RSS info page loads with a normal User-Agent and says *"Anyone can use the feed, all we ask is that you attribute the links back to We Work Remotely"* [S1]. It has per-category feeds for programming, DevOps, design and product, plus `expires_at` on every item [S1][S2]. WWR's JSON API is for **posting** jobs only, with a partner token, so the RSS feed is the way to read jobs [S3]. **Promote to P1.**
- **ATS company boards are the best way to get Italian on-site and hybrid tech jobs.** Ashby, Greenhouse, Lever (including its EU instance), Workable, SmartRecruiters, Recruitee and Personio all publish each employer's open jobs as public, keyless JSON or XML [S4]–[S12]. Live checks on 2026-12-23: **Satispay** has 74 jobs on Ashby, 55 of them in Italy. **Prima** has 87 on Lever EU, 37 in Italy. **Moneyfarm** has 12 on Workable, 8 in Italy. **Mollie** has 42 on Ashby, 8 in Italy [S13]. Every board returns the company's full list of open jobs, so "missing from the board" is a **strong** close signal, much stronger than for a keyword search. None of these ATSs publishes terms for its public board API. The data is the employer's own public advert, so credit and link to the employer's job page.
- **4dayweek.io** has a new documented, keyless API (v2) with a written licence [S14][S15]. It allows 60 requests/min, returns `expires_at`, and `country=IT` matched 116 jobs, 52 of them in engineering [S16]. The licence requires credit and a link, and forbids using results to *"build, train or populate a competing job board or a substantially similar database of employers or listings"* [S15]. A private, invite-only dashboard is arguably not that, but the wording is broad. **Ask 4dayweek by email before enabling it.**
- **Rejected:**
  - **Gone:** InfoJobs Italia has closed (*"Questa piattaforma è ufficialmente chiusa"*) [S17]. Talent.io's permanent-hire business was wound down in 2025 (secondary source only) [S25].
  - **No public read API:** StepStone and Monster partner integrations only accept jobs and send applications [S18]. Welcome to the Jungle has none; the only access is through scrapers [S19]. EURES still has none [S20].
  - **Not documented or not reachable:** the Bundesagentur für Arbeit API is undocumented [S21]. Jobgether sits behind a Cloudflare challenge and has no published terms [S22]. Remote.co, JustRemote and EU Remote Jobs have no API, or could not be reached.
  - **Off-target:** France Travail is official but licence-based and France-only [S23].
- **Low value but legitimate, for later:** Working Nomads (a small JSON feed linked from its footer, but its terms forbid building a competing product) [S24]; NoDesk RSS (its terms forbid commercial use without a licence) [S26]; Landing.jobs (an undocumented JSON endpoint with 65 jobs, none in Italy) [S27]; the Hacker News API (official, but "Who is hiring" posts are unstructured comments) [S28].

### Recommended additions, ranked against ADR 0016

| Rank | Source | Verdict | Why |
|---|---|---|---|
| 1 | **We Work Remotely RSS** (tech category feeds) | **Add to P1** | Feed use explicitly allowed with attribution [S1]. No key. `expires_at` gives an explicit close signal [S2]. Categories line up with the allowlist. About 66 of 100 items are "Anywhere in the World" [S2]. |
| 2 | **ATS boards: Ashby, Greenhouse, Lever (+EU)** | **Add to P1 as one adapter family**, driven by a company list | Keyless. Full descriptions [S4][S6][S8]. The full board means absence is a strong close signal. Best source for Italian on-site and hybrid jobs [S13]. Ashby gives `workplaceType` and optional compensation [S4]. Lever gives `workplaceType` and `salaryRange` [S8][S13]. |
| 3 | **ATS boards: Workable, SmartRecruiters, Recruitee, Personio** | **Add in P2**, same family | Keyless and documented as public [S9][S10][S11][S12]. Each needs a second request type or extra parsing: SmartRecruiters list items have no description, and Personio is XML. Recruitee has `close_at` [S11]. A SmartRecruiters single posting has `active` [S13]. |
| 4 | **4dayweek.io v2** | **P2, after written OK** | Documented, keyless, licensed, `expires_at`, an Italy filter [S14][S15][S16]. Clause (d) and revocation with deletion within 30 days need clearing first [S15]. |
| 5 | Hacker News API | Later | Official and has no rate limit [S28]. Mostly US startups. "Who is hiring" comments need parsing, and ADR 0016 bars AI calls in fetch. |
| 6 | Working Nomads, NoDesk, Landing.jobs | Skip for now | Small feeds, no Italy value, and terms that forbid a competing product or commercial use, or no terms at all [S24][S26][S27]. |
| — | InfoJobs IT, StepStone/Monster, WTTJ, Talent.io, EURES, BA Jobsuche, Jobgether, Remote.co, JustRemote, EU Remote Jobs, France Travail | Rejected | See "Rejected or off-target". |

## Comparison table

| Source | Auth | Limits | Italy/EU coverage | Remote flag | Salary | Full description | Posted date | Expiry / close signal | Paging | Terms |
|---|---|---|---|---|---|---|---|---|---|---|
| WWR RSS | None | Not stated | Remote, global; `region`/`country` per item | `region` (e.g. Anywhere, Europe Only) | No (inside description) | Yes (HTML) | `pubDate` | `expires_at` [S2] | None; 100 items per feed, one feed per category [S1][S2] | Free use with attribution links back [S1] |
| Ashby board | None [S4] | Not stated | Per company; Italian employers found [S13] | `workplaceType` OnSite/Remote/Hybrid; `isRemote` [S4] | `includeCompensation=true` [S4] | `descriptionHtml`/`descriptionPlain` [S13] | `publishedAt` (last published) [S4] | Absence from full board; `isListed=false` means link-only [S4] | None; whole board in one response | None published |
| Greenhouse board | None for GET [S6] | "may be rate limited" [S6] | Per company | No (location text) | Single job with `pay_transparency` only [S6] | `content=true` [S6] | `updated_at`, `first_published` | Absence | None | None published |
| Lever postings (+EU) | None for GET [S7] | Not stated | Per company; EU host `api.eu.lever.co` [S7] | `workplaceType` | `salaryRange` (min/max/currency/interval) [S13] | Yes | `createdAt` (ms epoch) in live data [S13] | Absence; only published postings shown [S7] | `skip`/`limit` | None published |
| Workable | None; documented public endpoint [S9] | Not stated | Per company | `telecommuting` [S13] | No (widget omits pay) | `description` with `details=true` [S13] | `published_on`, `created_at` | Absence | None | None published |
| SmartRecruiters | None for the Posting API [S10] | Customer API: 10 req/s [S10] | Per company; `location.country` [S13] | `location.remote`, `location.hybrid` | No | Single-posting call only (`jobAd.sections`) [S13] | `releasedDate` | Absence; `active` on single posting [S13] | `offset`/`limit` | None published |
| Recruitee | None [S11] | Not stated | Per company; `country_code` | `remote`, `hybrid`, `on_site` [S11] | `salary` object (often empty) [S13] | `description` + `requirements` | `created_at`, `published_at` | `close_at` [S11]; absence | None | None published |
| Personio XML | None [S12] | Not stated | Per company; mostly DACH/EU | No (office names) | No | `jobDescriptions` (can be empty) [S12][S13] | `createdAt` | Absence | None | None published |
| 4dayweek v2 | None [S14] | 60/min per IP; 429 + `Retry-After` [S14] | `country` filter; IT = 116 [S16] | `work_arrangement` | min/max in cents + currency + period [S14] | Yes (Markdown) [S16] | `posted_at` | `expires_at` [S14] | `page`, ≤100, `has_more` | Licence: credit + link; no competing board or "substantially similar database"; delete within 30 days if revoked [S15] |

## Per-source detail

### We Work Remotely (RSS), now cleared
- **Feeds:** all jobs at `https://weworkremotely.com/remote-jobs.rss`, plus one feed per category [S1]. The useful ones for the allowlist:
  - `remote-full-stack-programming-jobs`, `remote-back-end-programming-jobs`, `remote-front-end-programming-jobs`, `remote-programming-jobs`;
  - `remote-devops-sysadmin-jobs`, `remote-design-jobs`, `remote-product-jobs`;
  - `remote-customer-support-jobs` is only "adjacent" (IT support is not the same as customer support), so leave it off at first.

  Each is at `https://weworkremotely.com/categories/<name>.rss` [S1].
- **Fields:** title, region, country, state, skills, category, type, description (HTML), pubDate, `expires_at`, guid, link [S2]. A live sample on 2026-12-23 had 100 items: 66 "Anywhere in the World", 30 "USA Only", 1 each for "Europe Only" and "EMEA Only". 4 items had a country field mentioning Italy [S2].
- **Terms:**
  - *"Anyone can use the feed, all we ask is that you attribute the links back to We Work Remotely"* [S1].
  - The general Terms grant a *"non-transferable, non-sublicensable, non-exclusive, revocable, limited-purpose right to access and use the Materials"* [S29]. They contain no clause against feeds or a private display.
  - robots.txt allows everything except account and apply paths [S30].
- **Why the earlier 403s happened:** the RSS info page returned 200 to a plain `curl` with a generic User-Agent [S1]. The 403s came from the fetch tool, not a block on automated feed use.
- **The WWR API is not a read source:** `/api/v1/remote-jobs` lets partners *post* jobs. It needs *"a special token"* from WWR and allows 1,000 requests a day [S3].
- **Close detection:** `expires_at`, plus absence. Each feed carries only the latest 100 items, so a busy category can push an open job out of the feed. Rely on `expires_at` first, and use a longer absence window (e.g. 7 runs, like Jooble).
- **Adapter fit:** one adapter, 7 feed requests a day, XML parsing. Attribution label "We Work Remotely", linking to the item `link`.

### ATS company boards (one adapter family)
These are the employers' own public career-site APIs. They give full descriptions, structured locations, and on-site and hybrid jobs in Italy, which the remote boards miss.

- **Ashby:** `GET https://api.ashbyhq.com/posting-api/job-board/{board}?includeCompensation=true`. No auth is described [S4].
  - Fields: `location`, `address.postalAddress` (country, region), `secondaryLocations`, `isRemote` (true for Remote and Hybrid), `workplaceType`, `publishedAt`, `isListed`, and `compensation` [S4]. Live data adds `descriptionHtml`, `descriptionPlain`, `department`, `team`, `jobUrl`, `applyUrl` [S13].
  - Payloads can be large: Ashby's own board was 2.7 MB [S13].
  - Skip items with `isListed=false`: those jobs are meant to be reached only by direct link [S4].
- **Greenhouse:** `GET https://boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true`. GET needs no auth: *"Only the application submission endpoint … requires Basic Auth"*. *"Requests may be rate limited for security and traffic reasons"* [S6]. `content=true` adds the description, departments and offices [S6].
- **Lever:** `GET https://api.lever.co/v0/postings/{site}?mode=json`. EU-hosted accounts use `https://api.eu.lever.co/v0/postings/{site}` [S7]. Prima is on the EU host [S13]. Fields include `workplaceType`, `country`, `categories` (team, department, commitment), `salaryRange`, `createdAt`, `hostedUrl`, `applyUrl` [S8][S13].
- **Workable:**
  - Help centre: *"to get the list of your published jobs only, you can try … the below public endpoints"*: `https://www.workable.com/api/accounts/{subdomain}?details=true` [S9].
  - Live, that URL redirects (302) to `apply.workable.com/api/v1/widget/accounts/{subdomain}` [S13]. The widget path itself is **not documented** by Workable, so call the documented `www` URL and follow the redirect.
  - Fields: title, shortcode, department, function, industry, `telecommuting`, country, city, `locations[]`, `published_on`, `created_at`, url, `application_url`, and with `details=true` a `description` [S13].
- **SmartRecruiters:** `GET https://api.smartrecruiters.com/v1/companies/{id}/postings`.
  - The Posting API is one of the endpoints *"which contain publicly available data"* and can be used without authentication [S10]. API keys or OAuth are only needed for internal postings [S5].
  - List items have `location.country`, `remote`, `hybrid`, `function`, `department`, `releasedDate`. The description comes from the single-posting call (`jobAd.sections`), which also has `active` [S13]. That means one extra request per new job.
- **Recruitee:** `GET https://{company}.recruitee.com/api/offers/`. Public, filterable by department or tag [S11]. Fields include `locations[]` with `country_code`, `remote`, `hybrid`, `on_site`, `created_at`, `published_at`, `close_at`, `description`, `requirements`, `category_code`, `salary` [S11][S13].
- **Personio:** `https://{account}.jobs.personio.de/xml`. Fields: id, subcompany, office, department, name, `jobDescriptions` (HTML in CDATA), employmentType, seniority, schedule, yearsOfExperience, plus `occupationCategory` and `createdAt` in practice [S12][S13]. In Personio's own feed, `jobDescriptions` was empty [S13]. Whether accounts on `jobs.personio.com` use the same path is **UNVERIFIED**.
- **Terms (all of them):** none of these providers publishes terms of use for its public board endpoint [S4][S6][S7][S9][S11][S12]. Display the job as the employer's advert: company name plus "via Ashby/Greenhouse/…", link to the employer's hosted job page, and apply through the provider's apply URL. Do not emit JobPosting schema (already ruled out by ADR 0016). This reading is an inference, not a stated permission.
- **Close detection:** each response is the company's complete list of published jobs, so a job missing from an `ok` response really has been unpublished. The ADR 0016 rule of 2 consecutive `ok` runs fits well. Explicit extras: Recruitee `close_at` [S11], SmartRecruiters `active` [S13], Ashby `isListed` [S4].
- **Category mapping:** use the department and function fields: Ashby `department`/`team`; Greenhouse `departments` (needs `content=true`); Lever `categories.team`; Workable `department`/`function`; SmartRecruiters `function`/`department`; Recruitee `category_code`; Personio `occupationCategory` [S13]. Department names are free text chosen by each company, so add a title-keyword fallback.
- **Watch for slug collisions:** some slugs return 200 for an unrelated or empty account. For example, Workable `hype` and `prima` returned 200 with 0 jobs, while Prima's real board is on Lever EU [S13]. Always check the company name in the payload when adding a slug.

### How to build the target-company list
1. **Seed list (manual, versioned config):** Italian tech employers and EU tech employers with Italian offices. Live probes on 2026-12-23 [S13]:
   - **Italian employers:** Satispay (Ashby, 55 Italy jobs), Prima (Lever EU, 37), Moneyfarm (Workable, 8), Docebo (Ashby, 2), Facile.it (Greenhouse, 3 jobs, 0 tagged Italy).
   - **EU employers with Italy roles:** Mollie (Ashby, 8 Italy), Qonto (Ashby, 3), Datadog (Greenhouse, 3 of 390).
   - **No board found on any of the 7 ATSs:** Bending Spoons, Scalapay, Casavo, Everli, Musement, YOOX, Subito. They may use other systems.
2. **Find each company's ATS from its careers page.** The Apply links give it away: `jobs.ashbyhq.com/{x}`, `boards.greenhouse.io/{x}` or `job-boards.greenhouse.io/{x}`, `jobs.lever.co/{x}` or `jobs.eu.lever.co/{x}`, `apply.workable.com/{x}`, `{x}.recruitee.com`, `{x}.jobs.personio.de`, `careers.smartrecruiters.com/{x}`. This means reading one page per company by hand when adding it, which is not ongoing scraping.
3. **Validate with one GET** to the board API, and check the company name and job count.
4. **Store** `(ats, slug, display_name, host_region, added_at)` in a versioned config file, like the Jooble query list. The owner or invited users can suggest more companies through the admin page.
5. **Budget:** about 1 request per company per day, plus SmartRecruiters single-posting calls for new jobs only. 50–100 companies is light. Spread requests across the run and keep payloads gzipped in R2, as ADR 0016 already does.
6. **Filter:** keep jobs in the category allowlist **and** (Italy-based, or remote open to Italy/EU), so large global boards such as Datadog's 390 jobs do not flood D1.

### 4dayweek.io (new API v2)
- **Endpoints:** `GET /api/v2/jobs` and `GET /api/v2/jobs/{slug}`. The legacy `/api/v1` supports only `page`/`limit`. A read-only MCP endpoint is at `/api/mcp`. Described as *"free, public, no-auth"* [S14].
- **Limits:** 60 requests/min per IP across v1 and v2, with 429 and `Retry-After`. Edge cache of 60 seconds. Jobs refresh a few times a day; new ones can take up to 48h to appear [S14].
- **Filters:** `country`, `work_arrangement`, `category`, `level`, `schedule`, `skills`, `salary_min`/`salary_max`, `posted_after` (≤365 days), `q`, `sort` [S14]. Live: `country=IT` returned total 116; with `category=engineering`, 52 [S16].
- **Fields:** `locations[]` (country, continent, work arrangement, `is_primary`), `timezones`, `salary_min`/`salary_max` in cents plus currency and period, `posted_at`, `expires_at` [S14]. The description is Markdown [S16].
- **Terms:**
  - Scraping is banned, but *"This restriction does not apply to our documented public API and MCP endpoint … which you may use subject to the published rate limits and the licence below"* [S15].
  - The licence lets you *"use, display and incorporate the results … in your own product or service"*, provided you:
    - (a) credit 4dayweek.io and link to the job page;
    - (b) stay within the rate limits;
    - (c) do not present results as your own or misstate working-hours policy;
    - (d) do not use results *"to build, train or populate a competing job board or a substantially similar database of employers or listings"* [S15].
  - It is revocable; *"on revocation you must stop using the Results and delete any stored copies within 30 days"* [S15]. Terms last updated November 2026 [S15].
- **Verdict:** clause (d) is the risk. A private dashboard with a handful of users and no public listings is not a competing job board, but the dashboard does store a database of listings. Ask 4dayweek in writing, as with Adzuna, before enabling it. Revocation means deleting stored copies within 30 days, so the adapter needs a "purge source" path. That path is also useful in general.

### Hacker News (official API), for later
- Base URL `https://hacker-news.firebaseio.com/v0/`. `/v0/jobstories` returns up to 200 job stories. *"There is currently no rate limit"* [S28].
- Job stories are mostly YC startups (US-centric). The monthly "Who is hiring" threads are comments: free text with no fields. They would need parsing, possibly with AI, which ADR 0016 keeps out of fetch and normalization. Park it.

### Low-value or unclear sources
- **Working Nomads:** `https://www.workingnomads.com/api/exposed_jobs/` is linked from the site's own footer and returns a JSON array. Fields: url, title, description, company_name, category_name, tags, location, pub_date [S24]. Live: 39 jobs, 1 mentioning Italy [S24]. There are no API docs. The terms forbid using the service *"to build a competitive product or service"* [S24]. Not worth the risk for the volume.
- **NoDesk:** an RSS feed at `https://nodesk.co/remote-jobs/index.xml` [S26]. Its terms say *"You must not use any part of the content on our Site for commercial purposes without obtaining a licence"* and describe the site as for *"domestic and private use"* [S26]. A non-commercial portfolio might fit that, but there is no explicit feed permission. Skip.
- **Landing.jobs:** `https://landing.jobs/api/v1/jobs` returns JSON with `expires_at`, `gross_salary_low`/`high`, `remote`, `locations[].country_code` [S27]. It is not documented anywhere official, and a full pagination run on 2026-12-23 found 65 jobs, 0 in Italy (mostly Portugal) [S27]. Skip.

### Rejected or off-target
- **InfoJobs Italia:** the site now shows only *"Questa piattaforma è ufficialmente chiusa e non più disponibile"* [S17]. InfoJobs' developer API (developer.infojobs.net) covers Spain only (**UNVERIFIED** scope; not investigated further).
- **StepStone / Monster:** the StepStone partner programme is an XML job-feed integration for posting jobs and receiving applications [S18]. No public read or search API was found. Only scrapers turned up.
- **Welcome to the Jungle:** no official developer API. Third parties use the site's embedded Algolia search keys [S19]. That is scraping an internal endpoint, so excluded.
- **Talent.io:** the company went into court reorganisation in 2024 and its permanent-hiring business was wound down in 2025 (secondary source) [S25]. No API.
- **EURES:** still no official developer API. Only third-party scrapers of the portal's internal search turned up [S20].
- **Bundesagentur für Arbeit Jobsuche:** the community project documenting it says the agency offers no official API. It uses an undocumented public header key [S21]. Germany-only and undocumented, so excluded.
- **France Travail "Offres d'emploi":** official, but needs a licence contract via francetravail.io and covers France only [S23]. Revisit only if the scope widens to France.
- **Jobgether:** has a machine-readable `/api/v1/jobs` description aimed at AI agents. It publishes no terms, and links go to Jobgether's listing page rather than an apply URL [S22]. Server requests got a Cloudflare challenge page [S22]. Not usable for batch ingestion.
- **Remote.co, JustRemote, EU Remote Jobs:** remote.co timed out; JustRemote's `/api` is a "page not found"; euremotejobs.com returned 403/520. No official API or feed terms found (**UNVERIFIED**, could not be reached).
- **Paid "jobs data" APIs** that resell scraped listings (several vendors appeared in searches): out of scope, because the project rules out scraping and buying scraped data has the same problem.

## Implications for the design
- **WWR joins P1** as an RSS adapter (XML parsing, 7 category feeds, `expires_at`). Because each feed is capped at 100 items, use a 7-run absence window for WWR, like Jooble, so jobs pushed off a busy feed are not closed early.
- **Add an `ats` adapter family:** one module per ATS (Ashby, Greenhouse, Lever first), sharing a company-list config. Each `(ats, slug)` pair counts as its own "source instance" for run status, so one broken board is `failed` without affecting others. The attribution label is the company name plus "via <ATS>".
- **`source` vs `company` in the domain model:** for ATS jobs, the "source" is the employer itself. The dedup fingerprint (company + title + location) will often link an ATS record to the same job on Himalayas, Jobicy or Jooble. Under "richest record wins", the ATS version usually wins, with full description and structured location. ADR 0016 already handles this with no change.
- **Location rules table:** ATS data is structured (country codes, `workplaceType`), so map it directly instead of using free-text rules.
- **Purge-by-source path:** 4dayweek's revocation clause (and Adzuna's) needs a way to delete all stored data from one source within 30 days. Add it to the pruning step.
- **Written-permission queue:** 4dayweek joins Adzuna as "enable after a written OK".
- **User-Agent:** keep the generic `JobDashboard/1.0 (+<app URL>)`. The 403s from WWR came from the research fetch tool, not from a policy.

## Sources
- [S1] We Work Remotely RSS info page (fetched with curl, generic UA): https://weworkremotely.com/remote-job-rss-feed
- [S2] We Work Remotely live RSS (100 items, 2026-12-23): https://weworkremotely.com/remote-jobs.rss
- [S3] We Work Remotely API docs (posting API, partner token, 1,000/day): https://weworkremotely.com/api
- [S4] Ashby public job posting API: https://developers.ashbyhq.com/docs/public-job-posting-api
- [S5] SmartRecruiters Posting API overview: https://developers.smartrecruiters.com/docs/posting-api
- [S6] Greenhouse Job Board API: https://docs.greenhouse.io/job-board.html
- [S7] Lever postings API README: https://github.com/lever/postings-api
- [S8] Lever live postings (fields incl. `salaryRange`, `workplaceType`): https://api.eu.lever.co/v0/postings/prima?mode=json
- [S9] Workable help: "How do I use the Workable API" (public endpoints): https://help.workable.com/hc/en-us/articles/115012771647-How-do-I-use-the-Workable-API
- [S10] SmartRecruiters customer overview (unauthenticated Posting API, rate limits): https://developers.smartrecruiters.com/docs/customer-overview
- [S11] Recruitee Careers Site API, offers: https://docs.recruitee.com/reference/offers
- [S12] Personio, retrieving open job positions (XML): https://developer.personio.de/docs/retrieving-open-job-positions
- [S13] Live ATS probes on 2026-12-23: Ashby (`satispay`, `docebo`, `qonto`, `mollie`, `ashby`), Greenhouse (`facile`, `n26`, `datadog`), Lever (`api.eu.lever.co/.../prima`), Workable (`www.workable.com/api/accounts/moneyfarm?details=true` → 302 → `apply.workable.com/api/v1/widget/accounts/moneyfarm`), SmartRecruiters (`/v1/companies/smartrecruiters/postings` and a single posting), Recruitee (`bunq.recruitee.com/api/offers/`), Personio (`personio.jobs.personio.de/xml`). Counts are as of that date.
- [S14] 4dayweek.io developer docs: https://4dayweek.io/developers
- [S15] 4dayweek.io terms (section 10, "Licence to Use API and MCP Results", last updated November 2026): https://4dayweek.io/terms
- [S16] 4dayweek.io live API: https://4dayweek.io/api/v2/jobs?country=IT&limit=1 (and `&category=engineering`), and https://4dayweek.io/api/v1
- [S17] InfoJobs Italia home page (closure notice): https://www.infojobs.it/
- [S18] StepStone partner network page: https://www.stepstone.at/e-recruiting/en/cooperation-partner/become/ . Search found only scrapers for read access (negative evidence).
- [S19] Search for an official Welcome to the Jungle API returned only scrapers using its embedded Algolia keys (e.g. https://apify.com/automation-lab/welcome-to-the-jungle-jobs-scraper/api). Negative evidence only.
- [S20] Search for an official EURES API (2026) returned only third-party scrapers; EURES "what's new" page: https://eures.europa.eu/whats-new-eures-portal_en . Negative evidence only.
- [S21] bundesAPI Jobsuche API (community docs, states no official API): https://github.com/bundesAPI/jobsuche-api
- [S22] Jobgether agent API description: https://jobgether.com/astroapi/ai/jobs/docs ; live `/api/v1/jobs` returned a Cloudflare challenge on 2026-12-23.
- [S23] France Travail API Offres d'emploi (data.gouv.fr listing): https://www.data.gouv.fr/dataservices/api-offres-demploi
- [S24] Working Nomads feed and terms: https://www.workingnomads.com/api/exposed_jobs/ and https://www.workingnomads.com/terms-and-conditions
- [S25] talent.io company profile (secondary): https://yespress.io/talent-io
- [S26] NoDesk RSS and terms: https://nodesk.co/remote-jobs/index.xml and https://nodesk.co/legal/terms/
- [S27] Landing.jobs live endpoint (paginated 2026-12-23): https://landing.jobs/api/v1/jobs
- [S28] Hacker News API README: https://github.com/HackerNews/API
- [S29] We Work Remotely terms and conditions: https://weworkremotely.com/terms-and-conditions
- [S30] We Work Remotely robots.txt: https://weworkremotely.com/robots.txt
