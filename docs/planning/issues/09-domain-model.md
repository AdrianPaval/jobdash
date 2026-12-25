Type: grilling
Status: resolved
Assignee: claude (session 2026-12-23)
Blocked by: 07, 08
Map: ../map.md

# Decide the core domain model and glossary

## Question

What are the core entities and their relationships (e.g. Source, Posting, Company, Skill, Search, CV, CV version/clone, Application, User, Invite, Insight snapshot), their lifecycle states, and the agreed names? Output: GLOSSARY.md and the data model (tables, keys, indexes) as an ADR.

ADR: [adr/0018-core-data-model.md](../../adr/0018-core-data-model.md) · Glossary: [GLOSSARY.md](../../../GLOSSARY.md)

## Answer

Resolved 2026-12-23 in a grilling session (two rounds of 17 questions, plus five details derived from them and confirmed). Every recommendation was accepted. The full model is in ADR 0018, and the vocabulary is in GLOSSARY.md. In brief:

- **Depth:** full columns, keys and indexes for what is already decided (ingest, postings, jobs, companies, skills, roles, users and invites, AI and ops). Skeleton only for CVs, applications and insights; their own designs finish the columns through expand migrations.
- **Names:** a **posting** is one source's record (internal). A **job** is the canonical dedup group users see, and skills, saves and applications point at it. **Company** is its own table, matched on a normalized `name_key`.
- **Role families:** a new curated `role` table (EN/IT, aliases) plus `seniority` parsed from the title. The dictionary step runs first, the LLM batch fills gaps, and misses go to the review queue. This feeds scoring, insights and CV targeting.
- **Conventions:**
  - integer IDs for catalog data, random text IDs for user-owned rows;
  - epoch-ms UTC timestamps and snake_case singular table names;
  - CHECK enums mirrored in Zod, and JSON as Zod-validated TEXT;
  - AI costs in micro-USD;
  - jobs and postings are soft-closed; user data is hard-deleted with cascades.
- **Location and salary:**
  - location: `work_mode` + JSON `eligible_countries` on posting, and indexed `is_remote` / `italy_eligible` flags on job;
  - salary: normalized columns plus annual EUR derived at ingest from a versioned config.
- **Search:** FTS5 `job_fts` over open jobs (title, company, role and skill labels), with no descriptions.
- **Skills and descriptions:**
  - `job_skill` comes from the representative posting, and `skills_status` lives on job;
  - descriptions sit in a separate `posting_description` table, so pruning is a plain DELETE.
- **Access:** every user-owned row has `user_id` and goes through a data-access layer. Roles live on Better Auth's `user.role`. Invites store hashed codes, with an `invite_redemption` table. GDPR export is JSON from the user-owned tables.
- **CVs:** a JSON `content` document plus `cv_skill` rows. A `cv_snapshot` is taken when an application is sent, instead of keeping version history. Cloning copies the row. Uploads are recorded in `cv_import`.
- **Applications:** one `application` table also covers saved jobs. Statuses are provisional, and external applications are allowed.
- **Insights and review queue:** a long-format `market_stat` table, and one `unmapped_term` queue for skills and roles.
- **Ops:**
  - sources are defined in code, with runtime state in a `source` table;
  - `ingest_run` + `source_run`, and close-tracking columns on posting;
  - `app_setting`, `ai_usage` and `ai_price`.

Knock-on effects: ADR 0017's LLM output gains `role` + `seniority`, and the role seed list joins the build-time curation tasks. This unblocks [Prototype the dashboard and job search UX](10-dashboard-search-ux.md) and [Decide relevancy and market-fit scoring](14-relevancy-and-market-fit-scoring.md).
