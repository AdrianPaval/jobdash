Type: task
Status: open
Blocked by:
Map: ../map.md

# Ask Adzuna for written permission

> Deferred by the owner on 2026-12-23. Blocks nothing: it only gates whether the Adzuna adapter (decided as conditional in [Decide additional job sources beyond the starter set](12-decide-additional-sources.md)) ships. Do it any time before that adapter is built. The adapter rules and the permission-record gate are in ADR 0019.

## Question

Adzuna's API terms require a commercial licence to show listings "behind a login or paywall". This app is invite-only. Will Adzuna give written permission, or a free licence, for a personal, non-commercial portfolio app with a handful of users? (HITL: the owner sends the email.)

Checklist for the owner:
1. Register at developer.adzuna.com (free) to get `app_id`/`app_key`.
2. Email Adzuna's API support. Describe the app: personal portfolio, invite-only, at most a few users, no re-publication, attribution shown as their terms require, daily batch for `it`. Ask for written permission or the right plan.
3. Record the reply (date, who, what was allowed) as the resolution here. Also confirm the `it` country code works (`/v1/api/jobs/it/search/1`).
