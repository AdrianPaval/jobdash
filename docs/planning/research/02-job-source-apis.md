# Research: public job APIs for remote/global jobs and Italy

Researched 2026-12-22 against each provider's own docs, terms pages and live API responses. Every claim cites a source in the Sources list at the end, e.g. [S1]. Anything marked **UNVERIFIED** could not be confirmed from a primary source; the reason is given.

## Summary

- The **remote/global** side is well covered by free, keyless or free-key JSON APIs: **Himalayas, Jobicy, Remotive, RemoteOK**, and possibly the **We Work Remotely** RSS feed. All of them require visible attribution and a link back. Remotive and Himalayas forbid passing jobs on to other job boards or aggregators. That is fine for a private dashboard as long as it never re-publishes the jobs, for example as JobPosting structured data or a feed.
- The **Italy** side has only two usable official sources: **Adzuna** and **Jooble (it.jooble.org key)**. Both return only a short snippet of the description. Jooble's free key allows 100 requests a day, and Italy needs its own key.
- **Licensing catch with Adzuna:** its terms say *"You need a commercial licence if you show listings behind a login or paywall"* [S6]. An invite-only dashboard is behind a login. Either ask Adzuna for written permission or a licence, or leave it out at first.
- **Keeping closed postings vs. the terms:** Himalayas says to *"remove jobs once they expire"* [S9], and Adzuna says *"closed jobs removed"* from listings shown as live [S6]. Jobicy explicitly allows *"store, cache, process, and redistribute"* with credit [S10]. **Recommendation:** keep closed postings only as internal history and statistics, never shown as live or open listings. This is an interpretation, not explicit permission, except for Jobicy.
- **Closure detection** is first-class only on **Himalayas** (the single-job endpoint returns 200, 410 or 404, plus an `expiryDate`) [S8] and **Jobicy** (free batch `GET /api/jobs/status?ids=` returning active, closed or unknown, plus `expiryDate`) [S10]. WWR has `expires_at` in its RSS [S13]. Everywhere else, "closed" has to be inferred as **gone from the feed for N consecutive daily runs**.
- **Rejected:** Careerjet (needs the end user's IP and user agent on every call, so it is built for live display, not daily batch ingestion) [S15]; EURES (no documented public developer API) [S19]; Italy's SIISL/ANPAL (no public API found) [S20]; USAJobs (US federal jobs only, off-target); The Muse (US-centric, docs unreachable).

### Recommended starter set

| Priority | Source | Why |
|---|---|---|
| 1 | **Himalayas** | Free key: 60 requests/min and 10k/day. Cursor pagination. `locationRestrictions` includes Italy (5,152 jobs matched `country=Italy` on 2026-12-22). Salary, seniority, `expiryDate`, and 410 closure checks. Caching is explicitly allowed. |
| 2 | **Jobicy** | No key. `geo=italy` slug. Salary fields, `expiryDate`, free batch status endpoint. Storage is explicitly allowed. |
| 3 | **Remotive** | No key. Large curated remote feed. Fetch no more than 4 times a day. Attribution required. |
| 4 | **RemoteOK** | No key. Full feed in one call, with salary min/max and tags. Requires a dofollow link back. |
| 5 (Italy) | **Jooble (Italy key)** | Italy-wide coverage across many boards. 100 requests/day free. Snippet only. |
| 6 (Italy, pending OK) | **Adzuna `it`** | Strong Italy coverage with salary (including predicted salary), but the login clause needs clearing with Adzuna first. |
| Later | WWR RSS, Arbeitnow, Greenhouse/Lever per-company boards | See details below. |

## Comparison table

| Source | Auth | Limits | Coverage | Remote flag | Salary | Full description | Posted date | Expiry / close signal | Pagination | Storage terms |
|---|---|---|---|---|---|---|---|---|---|---|
| Himalayas | None; free key raises limits | Key: 60/min, 10k/day [S8] | Remote only, global; per-country filter | All remote; `locationRestrictions`, `timezoneRestrictions` | min/max/currency/period | Yes | `pubDate` (last updated) | `expiryDate` + single-job 200/410/404 | cursor, 20 per page | Cache allowed; remove when expired [S9] |
| Jobicy | None (paid key only for direct ATS links) | 30 req/s per IP; ≤1 automated pass/hour [S10] | Remote only; 51 geo slugs incl. `italy` [S11] | All remote; `jobGeo` | min/max/currency/period | Yes (HTML) | `pubDate` (feed = last 7 days, 3h delay) | `expiryDate` + `/api/jobs/status` (free, 100 IDs per call) | `nextCursor`/`hasMore`, ≤100 per page | Store/cache/redistribute allowed with credit [S10] |
| Remotive | None | ≤4 fetches/day; >2/min blocked [S2] | Remote only, global | All remote; `candidate_required_location` | free-text `salary` | Yes | `publication_date` (24h delay) | None; infer from disappearance | `limit` only | Not addressed; no resubmission to third parties [S2][S3] |
| RemoteOK | None | Not stated | Remote only, global | All remote; `location` text | `salary_min`/`salary_max` | Yes (HTML) | `epoch`, `date` | None; infer | Single full dump | Not addressed; dofollow link back required [S4] |
| WWR (RSS) | None | Not stated | Remote only, global | `region`, `country` | No (inside description) | Yes (HTML) | `pubDate` | `expires_at` [S13] | None (single feed) | **UNVERIFIED**: terms page returned 403 |
| Jooble | Key per country domain | Free: 100/day per key [S12] | Italy via it.jooble.org key [S14] | No (keyword "remote"/"smart working") | formatted string | Snippet only | `updated` | None; infer | `page`, `ResultOnPage` | **UNVERIFIED**: ToS not retrieved |
| Adzuna | `app_id` + `app_key` (free on signup) | Shown in account; "may vary" [S6] | 19 countries; Italy **UNVERIFIED from primary source** | No | min/max + `salary_is_predicted` | Snippet only [S5] | `created` | None; infer. Terms require removing closed jobs from live display | path `/search/{page}` | Login/paywall needs commercial licence [S6] |
| Arbeitnow | None | Not stated | Europe, mostly Germany; UK added [S7] | `remote` boolean | No | Yes (HTML) | `created_at` | None; infer | `?page=N`, 300 per page, `links.next` | Not stated; free use, commercial use paid [S7] |
| Greenhouse boards | None for GET [S16] | "may be rate limited" | Per company (you need its board token) | No (location text) | No | `content=true` | `updated_at`, `first_published` | Disappearance (**UNVERIFIED**) | none | Not stated |
| Lever postings | None for GET [S17] | Not stated for GET | Per company; EU instance available | `workplaceType` = remote/hybrid/on-site | optional | Yes | **UNVERIFIED** (`createdAt` not in field table) | Only published postings shown | `skip`/`limit` | Not stated |
| Careerjet | Basic auth with API key; needs `user_ip` + `user_agent` [S15] | Not stated | Many locales (`it_IT` **UNVERIFIED**) | No | min/max/type | Fragment | `date` | None | `page` ≤10, `page_size` ≤100 | Terms not retrievable. **Rejected** |

## Per-source detail

### Himalayas (remote, global)
- **Endpoints:** `/jobs/api` (browse), `/jobs/api/search` (filter by keyword, country, seniority, employment type, company, timezone, sort), and `/jobs/api/companies/:company/jobs/:slug` (single job: 200 means open, 410 means closed, 404 means unknown) [S8].
- **Auth and limits:** No key is required. A free key gives 60 requests/min and 10,000 per UTC day per account. Cached responses don't count. A 429 includes `Retry-After` [S8].
- **Pagination:** At most 20 per request. Use `cursor`/`nextCursor`; `offset` is deprecated and capped at 10k [S8].
- **Fields:** title, excerpt, companyName/Slug/Logo, employmentType, min/maxSalary, currency, salaryPeriod, seniority, locationRestrictions (empty means worldwide), timezoneRestrictions, categories, parentCategories, description, pubDate, expiryDate, applicationLink, guid [S8][S18].
- **Italy:** `country=Italy` returned totalCount 5,152 on 2026-12-22 [S18]. These are remote jobs open to applicants in Italy.
- **Terms:**
  - Personal and commercial use is allowed [S9].
  - Visible source credit with a link to the job or to himalayas.app is required [S8][S9].
  - The Apply button must use `applicationLink` [S9].
  - Jobs must not be passed on to other job boards, aggregators, Google Jobs or LinkedIn, including via JobPosting structured data [S8][S9].
  - *"Cache job data where you can… and remove jobs once they expire"* [S9].
  - Keep the key server-side [S9].
- **Close detection:** `expiryDate`, the single-job 410, and the docs' advice to re-read the feed daily and drop jobs that are no longer listed [S8].

### Jobicy (remote, global, Italy geo)
- **Endpoint:** `https://jobicy.com/api/jobs`. Parameters: `count` 1–100, `geo`, `industry`, `tag`, `cursor`, `level`, `type`, `employer`, `order`, `jobId`. The legacy `/api/v2/remote-jobs` is used only for single-job lookup [S10]. The `?get=locations` call still works and lists `italy` among 51 geo slugs [S11].
- **Auth and limits:** No key needed. Limit is 30 req/s per IP. Run at most one automated pass per hour and avoid minute :00. A paid key ($0.01 per job) only adds direct ATS URLs [S10].
- **Fields:** id, url, jobTitle, companyName, companyLogo, companySlug, jobIndustry, jobType, jobGeo, jobLevel, jobExcerpt, jobDescription, pubDate, expiryDate, salaryMin/Max/Currency/Period [S10].
- **Coverage window:** The feed covers only the last 7 days, with a 3h publishing delay [S10]. A daily refresh captures everything.
- **Terms:**
  - Credit Jobicy as the source, and link applies to the Jobicy job page [S10].
  - *"You may store, cache, process, and redistribute job data as needed, keeping Jobicy credited"* [S10].
  - Do not present listings as your own, and do not build spam or misleading job databases [S10].
- **Close detection:** `GET /api/jobs/status?ids=` takes 1–100 IDs and is free. It returns `active`, `closed` (expired, filled or past expiry) or `unknown` (do not treat as closed). The single-job lookup returns 410 when closed. Closed jobs' content cannot be re-fetched, so store it at ingest [S10].

### Remotive (remote, global)
- **Endpoint:** `GET https://remotive.com/api/remote-jobs`. Parameters: `category`, `company_name`, `search`, `limit`. No auth for the public API; a paid private API is also offered [S2].
- **Limits:** At most about 4 fetches a day. More than 2 requests a minute gets blocked [S2][S3].
- **Fields:** id, url, title, company_name, company_logo, category, job_type, publication_date, candidate_required_location, salary (free text), description [S2].
- **Terms:**
  - Link back to the Remotive URL **and** name Remotive as the source [S2].
  - Do not submit jobs to third-party sites (Jooble, Neuvoo, Google Jobs, LinkedIn Jobs…) [S2][S3].
  - Do not use listings to collect signups or emails [S2].
  - Jobs are delayed 24h [S2].
  - Storage is not addressed.
- **Observation:** On 2026-12-22, `?limit=5` reported `total-job-count: 13` [S3]. The public feed may now be small or capped. **UNVERIFIED** whether the full feed without `limit` is larger; check this in the first ingest.
- **Close detection:** None. Infer it from disappearance.

### RemoteOK (remote, global)
- **Endpoint:** `GET https://remoteok.com/api` returns a JSON array. Element 0 is the legal notice; the rest are jobs [S4].
- **Fields:** id, slug, epoch, date, company, company_logo, position, tags, description (HTML), location, salary_min/salary_max (0 means not stated), apply_url, url, original, verified [S4].
- **Terms:** *"Please link back (with follow, and without nofollow!) to the URL on Remote OK and mention Remote OK as a source."* Do not use the logo without permission; do use the name. Access is suspended if these are ignored [S4]. Limits are not stated.
- **Close detection:** None. Infer from disappearance.

### We Work Remotely (remote, RSS)
- **Feed:** `https://weworkremotely.com/remote-jobs.rss`. Items carry title, region, country, state, skills, category, type, description (HTML), pubDate, **expires_at**, guid, link, and sometimes media:content [S13].
- **Terms:** **UNVERIFIED.** The RSS info page and terms of service both returned HTTP 403 to automated fetches. Treat it as a Phase 2 source until its terms are read in a browser.

### Jooble (Italy)
- **Getting a key:** Fill in the form on each country domain. *"Each Jooble domain (country) requires its own unique REST API key."* A jooble.org key covers only the US [S12]. The Italian form at it.jooble.org/api/about shows "Paese: Italia" [S14].
- **Request:** `POST https://jooble.org/api/{key}` with a JSON body: keywords (required), location (required), radius, salary, page, ResultOnPage, SearchMode, companysearch [S12]. Whether Italian keys use `it.jooble.org/api/{key}` as the host is **UNVERIFIED**; confirm it when the key arrives.
- **Limits:** The free plan allows 100 requests/day per key, reset at midnight UTC. A 429 means the limit is used up. Higher limits are available on request [S12].
- **Fields:** totalCount, then per job: id, title, location, snippet, salary (string), source, type, link, company, updated [S12]. There is no remote flag; query for "remote" or "smart working" (an inference).
- **Terms:** **UNVERIFIED.** Jooble's ToS was not retrieved. The about page frames the API as showing Jooble results "on your website in your own design" [S1].
- **Close detection:** None. Infer from disappearance.

### Adzuna (Italy and others)
- **Auth:** `app_id` and `app_key`, issued free on registration with no payment details [S5][S6].
- **Search:** `/v1/api/jobs/{country}/search/{page}`. Parameters include what, what_exclude, where, results_per_page, sort_by, salary_min, full_time, permanent [S5]. **Italy code `it`: UNVERIFIED from a primary source.** Adzuna's docs only show `gb`, and third-party lists name Italy among 19 countries. Verify with the API's countries endpoint, or by calling `/jobs/it/search/1` on day one.
- **Fields:** id, created, title, description (*"we currently only provide a snipped of the job description"*), redirect_url, salary_min/max, salary_is_predicted, contract_type, contract_time, category, location (area, display_name), company, latitude/longitude [S5].
- **Limits:** *"The plans available to you, and their limits and features, are shown in your account… We may vary limits"* [S6]. No public numbers.
- **Terms:**
  - Label each displayed advert "Adzuna" at least 116×23 px, linked to Adzuna [S6].
  - Personal job search and personal or academic research are permitted [S6].
  - *"You need a commercial licence if you show listings behind a login or paywall"* [S6]. **This conflicts with an invite-only app.**
  - *"Listings you show as live must be refreshed regularly, and closed jobs removed."* On termination, remove the data unless your plan allows keeping it [S6].
- **Close detection:** None in the API. Infer from disappearance.

### Arbeitnow (Europe)
- **Endpoint:** `https://www.arbeitnow.com/api/job-board-api`, plus a `.co.uk` variant. No key, signup or auth. `?page=N`, 300 per page, follow `links.next` until null. Refreshed hourly. Optional `visa_sponsorship` filter [S7].
- **Fields:** slug, company_name, title, description, remote (boolean), url, tags, job_types, location, created_at [S7].
- **Coverage:** "Latest jobs in Europe", sourced from ATSs (Greenhouse, SmartRecruiters, Join, Teamtailor, Recruitee, Ashby…) [S7]. The first page sampled on 2026-12-22 was mostly Germany, with 0 Italy jobs among 13 visible [S21]. Low value for Italy.
- **Terms:** Free to use. Commercial use: *"propose a monthly fee in €"*. No attribution clause stated [S7].

### Greenhouse and Lever company boards (optional later)
- **Greenhouse:** `GET https://boards-api.greenhouse.io/v1/boards/{board_token}/jobs?content=true`. No auth for GET. Fields: updated_at, location.name, content, first_published. "Requests may be rate limited" [S16].
- **Lever:** `GET https://api.lever.co/v0/postings/{site}` (EU: `api.eu.lever.co`). No auth documented for GET. `workplaceType` is remote/hybrid/on-site/unspecified, and only published postings are shown [S17].
- **Use:** Useful for a hand-picked list of target companies, e.g. Italian tech firms. Each needs its board token or site name, and neither documents API terms.

### Rejected or off-target
- **Careerjet:** Basic auth with an API key per publisher site. Requires `user_ip` and `user_agent` of the end user who triggered the call; omitting either gives 403. At most 10 pages of 100 results [S15]. The API is built for live search display, not daily batch ingestion and storage, and its terms were not retrievable.
- **EURES:** No official public developer API or documentation found. Only third-party scrapers of the portal turned up [S19]. Excluded because the project rules out scraping.
- **SIISL (Italian Ministry of Labour / INPS) and ANPAL:** a portal for citizens and firms only. No public API or open-data vacancy feed found [S20]. ANPAL has been abolished.
- **USAJobs:** official free API, but US federal jobs only. Off-target, not investigated further [S22].
- **The Muse:** docs and API returned 403. Rate limits (500/h without a key, 3,600/h with one) appear only on third-party directories, so **UNVERIFIED**. US-centric, so skipped.
- **Indeed / LinkedIn:** no public job-search API for third parties is offered (**UNVERIFIED**, not researched here). Not usable without scraping.

## Implications for the design
- **Closure detection model:** store `first_seen`, `last_seen` and `closed_at` for each source. Mark a job closed when:
  - the source gives an explicit signal (Himalayas 410, Jobicy status `closed`, or `expiryDate`/`expires_at` passed); or
  - it has been absent from the source's feed or results for about 2 consecutive daily runs.
- **Search-based sources (Jooble, Adzuna) need care:** a job missing from a keyword query is weak evidence of closure. Use fixed, stable query sets.
- **Store full descriptions at ingest.** Most sources cannot return closed jobs afterwards (e.g. Jobicy [S10]).
- **Every job card needs attribution** (source name plus link back) and must apply through the source's URL, e.g. Himalayas `applicationLink`.
- **Never emit JobPosting schema or public feeds** of these jobs (Himalayas and Remotive terms).
- **Daily budget:** Jooble's 100/day is the binding constraint. Plan about 10–20 Italian keyword×location queries × 1–3 pages.

## Sources
- [S1] Jooble API about page (US): https://jooble.org/api/about
- [S2] Remotive API README: https://github.com/remotive-com/remote-jobs-api
- [S3] Remotive live API legal notice: https://remotive.com/api/remote-jobs?limit=5
- [S4] RemoteOK API and legal notice: https://remoteok.com/api
- [S5] Adzuna search docs: https://developer.adzuna.com/docs/search (and overview: https://developer.adzuna.com/overview)
- [S6] Adzuna API terms of service: https://developer.adzuna.com/docs/terms_of_service
- [S7] Arbeitnow job board API: https://www.arbeitnow.com/blog/job-board-api
- [S8] Himalayas remote jobs API docs: https://himalayas.app/docs/remote-jobs-api
- [S9] Himalayas terms (API clause 113): https://himalayas.app/terms
- [S10] Jobicy jobs API/RSS docs: https://jobicy.com/jobs-rss-feed
- [S11] Jobicy locations: https://jobicy.com/api/v2/remote-jobs?get=locations
- [S12] Jooble REST API documentation (help center): https://jooblehelpcenter.freshdesk.com/en/support/solutions/articles/60001448238-rest-api-documentation
- [S13] We Work Remotely RSS: https://weworkremotely.com/remote-jobs.rss
- [S14] Jooble Italy API key page: https://it.jooble.org/api/about
- [S15] Careerjet partner API: https://www.careerjet.com/partners/api
- [S16] Greenhouse Job Board API: https://docs.greenhouse.io/job-board.html
- [S17] Lever postings API: https://github.com/lever/postings-api
- [S18] Himalayas live search (country=Italy): https://himalayas.app/jobs/api/search?country=Italy&limit=1
- [S19] Search for an official EURES API returned only third-party scrapers (e.g. https://apify.com/kadi_bence/eures-jobs-scraper). No official doc found, so this is negative evidence only.
- [S20] SIISL portal announcement: https://www.lavoro.gov.it/notizie/pagine/piattaforma-siisl-aperta-cittadini-e-imprese
- [S21] Arbeitnow live API: https://www.arbeitnow.com/api/job-board-api
- [S22] USAJobs developer site: https://developer.usajobs.gov/
