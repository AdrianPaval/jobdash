Type: research
Status: resolved
Blocked by:
Map: ../map.md

# Research: additional official job sources beyond the starter set

## Question

Findings: [research/11-additional-sources.md](../research/11-additional-sources.md)

Beyond the sources already covered in [Research: Public job board APIs for remote/global and Italy](02-job-source-apis.md), which other **official APIs or feeds** (no scraping) could feed tech and adjacent jobs (software, data, DevOps, QA, design, product, IT support, security) into an invite-only private dashboard, especially for **Italy and the EU**? Look at:
- Italian and EU job boards with partner APIs or feeds (e.g. InfoJobs Italia, Monster/StepStone partner feeds, Welcome to the Jungle, Talent.io-like boards);
- tech-only remote boards with APIs or RSS (e.g. Working Nomads, NoDesk, Remote.co, JustRemote, 4dayweek, EU Remote Jobs, Landing.jobs);
- ATS public board APIs (Greenhouse, Lever, Ashby, Workable, SmartRecruiters, Recruitee, Personio) and how to build a target-company list of Italian and EU tech employers;
- We Work Remotely's terms, which returned 403 to automated fetches before;
- anything launched recently.

For each: auth, limits, terms (storage, display behind a login, attribution, re-publication), Italy/EU coverage, fields, and close/expiry signals. Rank them against the P1 adapter model in ADR 0016.

## Answer

- **We Work Remotely RSS is cleared and should join P1.** Its feed page says "Anyone can use the feed, all we ask is that you attribute the links back". The tech category feeds carry `expires_at`. WWR's JSON API is only for posting jobs.
- **ATS company boards are the main new source for Italy.** Ashby, Greenhouse and Lever (including the EU host) go into P1 as one adapter family, driven by a versioned list of target companies. Workable, SmartRecruiters, Recruitee and Personio follow in P2. All are keyless with full descriptions, and absence from a full board is a strong close signal. Live checks found Satispay (55 Italy jobs), Prima (37) and Moneyfarm (8). None of these ATSs publishes API terms, so credit the employer and link to its job page.
- **4dayweek.io v2** is documented and licensed, with `expires_at` and 116 Italy jobs. Its licence forbids populating a "substantially similar database of listings", and stored copies must be deleted within 30 days if it is revoked. Enable it only after a written OK, like Adzuna.
- **Rejected:** InfoJobs Italia (closed), StepStone/Monster (write-only partner feeds), Welcome to the Jungle (no API), Talent.io (wound down), EURES and BA Jobsuche (no official API), Jobgether (Cloudflare challenge, no terms), Remote.co, JustRemote and EU Remote Jobs (no API or unreachable). France Travail is France-only. Working Nomads, NoDesk, Landing.jobs and HN are low value or have restrictive terms.
- **Design follow-ups:** a 7-run absence window for WWR (feeds hold only 100 items), a purge-by-source path for revocable licences, and one run status per ATS board.
