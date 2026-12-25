Type: task
Status: open
Blocked by:
Map: ../map.md

# Ask Himalayas about keeping closed postings for statistics

> Deferred, like [Ask Adzuna for written permission](13-adzuna-permission.md) and [Ask 4dayweek for written permission](16-4dayweek-permission.md). Blocks nothing. Until a reply is recorded, [ADR 0025](../../adr/0025-market-insights-catalogue-and-aggregation.md) keeps Himalayas' closed postings for **100 days from first seen** (`closedRetentionDays`), then hard-deletes them. A yes sets that to unlimited, so time-to-close and as-of recomputes get the full history. Raised in [Decide the market insights catalogue and aggregation](23-market-insights-catalogue.md).

## Question

Himalayas' terms say to "cache job data where you can… and remove jobs once they expire" (113(d)) and "must not collect or republish data in bulk" (30A) ([research 22](../research/22-market-insights-data.md), §2). Market insights need the metadata of closed postings to compute 90-day aggregates: title, company, dates, skills and salary. They never need the description, and closed jobs are never displayed. Will Himalayas confirm in writing that this is allowed? (HITL: the owner sends the email.)

Checklist for the owner:
1. Email Himalayas (contact on https://himalayas.app/docs/remote-jobs-api or the terms page). Describe the app:
   - a personal, invite-only portfolio dashboard with a handful of users, `noindex`, no public feeds, API or re-publication;
   - every displayed job credits Himalayas and links to it, and expired jobs disappear from all listings at once;
   - one daily incremental fetch within the documented limits, with the free key.
2. Ask whether closed postings' **metadata** (no descriptions; those are dropped within 90 days of closing) may be kept internally, indefinitely or for a stated period, **only to compute aggregate statistics**: skill demand, salary ranges, time-to-close. The statistics show counts and shares, never individual jobs.
3. Record the reply (date, who, what was allowed, any period) as the resolution here, and later as `docs/source-permissions/himalayas.md` in the repo. Then set Himalayas' `closedRetentionDays` to what was granted. If the answer is no, keep the 100-day bound, or purge closed Himalayas postings at close and drop Himalayas from time-to-close.
