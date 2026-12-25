Type: grilling
Status: resolved
Assignee: claude (session 2026-12-23)
Blocked by: 11
Map: ../map.md

ADR: [adr/0019-additional-job-sources.md](../../adr/0019-additional-job-sources.md)

# Decide additional job sources beyond the starter set

## Question

Given [Research: additional official job sources beyond the starter set](11-research-additional-sources.md), which extra sources do we add, in which phase, and with what adapter-specific rules (fetch strategy, close signals, attribution), per ADR 0016?

Sources that need written permission (Adzuna, 4dayweek) are decided as **conditional**: their phase and adapter rules are set now, and they ship only once permission is recorded. Adzuna's email in [Ask Adzuna for written permission](13-adzuna-permission.md) was deferred by the owner on 2026-12-23 and no longer blocks this ticket.

## Answer

Resolved 2026-12-23 in a grilling session (one round, all 12 recommendations accepted). The full design is in ADR 0019. In brief:

- **P1 additions:** We Work Remotely RSS (7 tech category feeds; close on `expires_at`, 7-run absence fallback; credit "We Work Remotely") and ATS boards on Ashby, Greenhouse and Lever (incl. EU host).
- **P2 additions:** Workable, SmartRecruiters, Recruitee, Personio boards; 4dayweek.io v2 and Adzuna `it`, both **conditional** on a recorded written permission.
- **ATS boards:** each `(ats, slug)` is its own `source` row (key `ashby:satispay`, new `adapter` column on ADR 0018's `source`), synced from an owner-maintained, versioned company config (~100 cap, pnpm validation script, no user suggestions). Seed: Satispay, Mollie, Qonto, Docebo, Prima, Facile.it, Datadog. Kept only if in the category allowlist AND Italy-eligible, from structured location fields. Close on 2-run absence plus `isListed`/`close_at`/`active`; a board returning 0 jobs while it has ≥3 open is `degraded`. Credit "<Company> · via <ATS>", link to the employer's job page.
- **Permission gate:** `requiresPermission` in the adapter registry plus `docs/source-permissions/<source>.md`; without it the source can't be enabled.
- **4dayweek:** `country=IT` per allowlist category + one EU-remote query, `expires_at`, 2-run fallback. New ticket: [Ask 4dayweek for written permission](16-4dayweek-permission.md).
- **Adzuna:** Jooble's query set on `/jobs/it/search`, budget counter, 7-run absence, predicted salaries not stored, linked ≥116×23 px label.
- **Purge source:** owner action for any source; deletes postings, descriptions and R2 files, recomputes representatives, deletes orphaned jobs except those tied to applications/saved lists, which become external applications.
- **Not adopted / rejected:** HN, Working Nomads, NoDesk, Landing.jobs later; InfoJobs, StepStone, WTTJ, EURES and others rejected (ADR alternatives).
