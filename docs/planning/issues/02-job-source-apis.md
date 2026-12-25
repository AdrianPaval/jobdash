Type: research
Status: resolved
Blocked by:
Map: ../map.md

# Research: Public job board APIs for remote/global and Italy

## Question

Which job sources offer official, free (or free-tier) APIs/feeds usable by a personal non-commercial app, covering (a) remote/global jobs and (b) Italy? For each candidate (e.g. Adzuna, Jooble, Remotive, RemoteOK, Arbeitnow, Himalayas, We Work Remotely RSS, Jobicy, The Muse, USAJobs-like, EURES, Careerjet, any Italian sources): auth, rate limits, terms of use (storage, display, attribution, caching), countries covered, fields returned (title, company, location, remote flag, salary, description, posted date, tags/skills), pagination, historical availability, and how a closed/expired posting can be detected. Recommend a starter set.

Findings: [research/02-job-source-apis.md](../research/02-job-source-apis.md)

## Answer

- **Starter set:** Himalayas (free key; Italy-eligible remote jobs; `expiryDate` and 410 close check), Jobicy (no key; `geo=italy`; free batch status endpoint; storage explicitly allowed), Remotive and RemoteOK (no key; attribution and link back required). For Italy: Jooble with an it.jooble.org key (100 req/day, snippet only).
- **Adzuna (`it`):** strong Italy coverage, but its terms require a commercial licence for listings shown "behind a login", which an invite-only app is. Get written OK from Adzuna before adding it.
- **Closed postings:** only Himalayas, Jobicy and WWR give expiry or close signals. Elsewhere, infer closure from absence across daily runs. Keep closed jobs as internal history, not live listings (Himalayas and Adzuna require removing expired jobs from display). Store full descriptions at ingest.
- **Rejected:** Careerjet (needs end-user IP per call), EURES (no public API), SIISL/ANPAL (no API), USAJobs (US only), The Muse (unverified, US-centric).
- **Never re-publish** jobs as feeds or JobPosting schema (Himalayas and Remotive terms).
- Details: [research/02-job-source-apis.md](../research/02-job-source-apis.md)
