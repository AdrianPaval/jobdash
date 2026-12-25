Type: task
Status: open
Blocked by:
Map: ../map.md

# Ask 4dayweek for written permission

> Deferred, like [Ask Adzuna for written permission](13-adzuna-permission.md). Blocks nothing: it only gates whether the 4dayweek adapter (P2, decided as conditional in [Decide additional job sources beyond the starter set](12-decide-additional-sources.md), ADR 0019) ships. Do it any time before that adapter is built.

## Question

4dayweek.io's API licence (terms §10, November 2026) forbids using results to "build, train or populate a competing job board or a substantially similar database of employers or listings", and requires deleting stored copies within 30 days if revoked. This dashboard stores listings. Will 4dayweek confirm in writing that a personal, non-commercial, invite-only portfolio app with a handful of users and no public listings is allowed? (HITL: the owner sends the email.)

Checklist for the owner:
1. Email 4dayweek (contact from https://4dayweek.io/developers or the terms page). Describe the app: personal portfolio, invite-only, a few users, `noindex`, no public feeds or re-publication, credit + link on every job, daily batch within 60 req/min, `country=IT` plus EU-remote queries, a purge path to delete everything within 30 days on revocation.
2. Ask for explicit written confirmation that this is not a "substantially similar database" under clause (d).
3. Record the reply (date, who, what was allowed) as the resolution here, and later as `docs/source-permissions/4dayweek.md` in the repo (ADR 0019's gate).
