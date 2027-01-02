# 0018. Core data model: postings grouped into jobs, curated skills and roles, user-owned data behind one access layer

- Status: Accepted (`source` gains an `adapter` column per [0019](0019-additional-job-sources.md); `market_stat` finished, `market_day`, `job.requisition_key` and posting salary/backlog columns added by [0025](0025-market-insights-catalogue-and-aggregation.md); CV tables finished, `user_pref` and `invite.lang` added by [0026](0026-cv-content-schema-cloning-and-active-cv.md); `ai_result` added by [0027](0027-ai-feature-catalogue-and-guardrails.md); `cv_import` finished by [0028](0028-cv-import-pipeline.md); `application` finished, `application_event` and `cv.tailored_for_job_id` added by [0029](0029-application-tracker.md))
- Date: 2026-12-23

## Context

[0003](0003-d1-and-drizzle.md) fixes D1 + Drizzle: no transactions, at most 100 bound parameters per statement, and `db.batch()` as the only atomic grouping. [0016](0016-daily-ingestion-sync-design.md) fixes ingestion: per-source adapters, linked dedup, guarded close detection, and descriptions removed 90 days after closing. [0017](0017-skill-extraction-and-normalization.md) fixes skills: a curated taxonomy, an alias table, and dictionary + batch LLM extraction. [0006](0006-better-auth.md) fixes auth: Better Auth, admin/user roles and invite gating. [0007](0007-ai-sdk-gateway-byok-spend-cap.md) fixes the AI ledger. This record fixes the entities, their names, keys, indexes and lifecycles. The vocabulary is in [GLOSSARY.md](../../GLOSSARY.md). Decided in [Decide the core domain model and glossary](../planning/issues/09-domain-model.md).

## Decision

### Depth
- **Full detail** (columns, keys, indexes) for what is already decided: sources and ingest, postings, jobs, companies, skills, roles, users and invites, and AI and ops.
- **Skeleton only** (entity, keys, relationships, lifecycle) for CVs, applications and insights. Their own tickets finish the columns, added through expand migrations ([0012](0012-expand-contract-migrations.md)).

### Conventions
- **IDs:**
  - Catalog and ingest tables (source runs, postings, jobs, companies, skills, roles and their join tables) use `INTEGER PRIMARY KEY` autoincrement: compact, with fast joins at high volume.
  - Auth tables and every user-owned row use random text IDs (Better Auth's default generator), so they can't be guessed from URLs.
- **Time:** integer epoch milliseconds, UTC (Drizzle `integer({ mode: "timestamp_ms" })`). Calendar days are stored as `TEXT` in `YYYY-MM-DD` format. Mutable tables have `created_at` and `updated_at`.
- **Names:** snake_case, singular table names.
- **Enums:** `TEXT` with a `CHECK` constraint, mirrored by a Zod enum in the shared `db` package.
- **JSON:** stored as `TEXT` and validated by Zod on every read and write.
- **Money:**
  - AI costs are integer **micro-USD**.
  - Salaries are stored in the posting's currency, plus derived annual EUR values.
- **Deletion:**
  - Postings and jobs are soft-closed (`closed_at`) and never deleted.
  - All user data is **hard-deleted** through `ON DELETE CASCADE` from `user`. R2 objects are purged in Better Auth's `databaseHooks.user.delete.before` ([0006](0006-better-auth.md)) ([0005](0005-private-r2-for-cv-files.md)).
- **Access:** every user-owned table has a `user_id`. Reads and writes go through a data-access layer that requires the session user ID. Shared catalog data (jobs, skills, roles) is read-only to users.

### Jobs and sources

The vocabulary: a **posting** is one source's record. A **job** is the canonical group of postings that users search, save and apply to. Users only ever see jobs.

**`source`**: runtime state only. Schemas and limits live in the code's adapter registry, attribution in `core/jobs`.
| column | notes |
|---|---|
| `key` TEXT PK | `himalayas`, `jobicy`, `remoteok`, `weworkremotely`, `jooble`, …, or `<ats>:<slug>` for a company board |
| `adapter` TEXT | the code that reads it: the ATS for a board, otherwise the key |
| `name` TEXT null | the company, for a board (2026-12-27) |
| `removed_at` null | when a board left the company list (2026-12-27) |
| `enabled` INT | the owner can switch a source off |
| `high_water_mark` TEXT null | incremental cursor (Himalayas) |
| `last_ok_run_at` | drives the 48 h stale notice |
| `request_day` TEXT, `request_count` INT | daily request budget (Jooble stops at 90) |

**`ingest_run`**: one row per Workflow run, kept 1 year.
`id`, `instance_id` UNIQUE (the Workflow instance, so a repeated first step finds its run; 2026-12-27), `trigger` (cron | manual), `status` (running | ok | partial | failed), `started_at`, `finished_at`.

**`source_run`**: one row per source per run.
`id`, `ingest_run_id` FK, `source_key` FK, `status` (ok | degraded | failed), `fetched`, `new`, `updated`, `closed`, `reopened`, `invalid`, `problem` (a short code, never text from the source; 2026-12-27, was `errors`), `duration_ms`.
Unique `(ingest_run_id, source_key)`. Index `(source_key, id DESC)` for the admin page and for counting consecutive `ok` runs.

**`company`**
`id`, `name` (display), `name_key` UNIQUE (normalized, also used in the fingerprint), `website_url` null, `logo_url` null, `created_at`. Matched on `name_key` only, with no fuzzy merging. An owner merge tool can come later.

**`posting`**
| group | columns |
|---|---|
| identity | `id`, `source_key` FK, `source_id`, `job_id` FK (not null), `company_id` FK |
| content | `title`, `category` (allowlist value), `url`, `apply_url`, `content_hash`, `has_full_description` |
| location | `work_mode` (remote \| hybrid \| onsite \| unknown), `eligible_countries` JSON (ISO-3166 alpha-2; `[]` = worldwide, null = the source doesn't say), `location_text`, `city` null, `country` null |
| salary | `salary_min`, `salary_max`, `salary_currency`, `salary_period` (year \| month \| day \| hour), `salary_text`, `salary_annual_eur_min`, `salary_annual_eur_max`, `salary_origin` (field \| text), `salary_parser_version`, `salary_config_version`, all null when unknown |
| lifecycle | `posted_at`, `expires_at` null, `first_seen_at`, `last_seen_at`, `last_seen_run_id`, `missed_ok_runs`, `closed_at` null, `close_reason` null (expired \| gone_410 \| status_closed \| absent \| stale), `reopened_count`, `updated_at` |

Indexes:
- unique `(source_key, source_id)`;
- `(job_id)`;
- `(source_key) WHERE closed_at IS NULL`, for close detection;
- `(closed_at)`, for pruning.

The annual EUR values are derived at ingest from a versioned static FX and working-hours config, and again when it changes (2027-01-01, [#22](https://github.com/AdrianPaval/jobdash/issues/22)). It lives in code, `core/ingest/salary/annual.ts`, and not in `app_setting`:
- **Rates:** the European Central Bank's reference rates of 2026-12-31, updated by hand.
- **Periods:** a month × 12, or × 13 to × 15 when the text says so; an hour × 2,080; a day has no annual value, because daily rates are mostly freelance.
- **Limits:** outside €8k–€400k a year there is no annual value.

**`posting_description`**: kept separate, so the hot `posting` table stays narrow and pruning is a plain `DELETE`.
`posting_id` PK/FK (cascade), `html_sanitized`, `text_plain`, `content_hash`. Deleted 90 days after the job closes ([0016](0016-daily-ingestion-sync-design.md)).

**`job`**
| group | columns |
|---|---|
| identity | `id`, `fingerprint` (indexed, **not** unique: it only groups within a 30-day window), `company_id` FK, `representative_posting_id` FK |
| display (copied from the representative) | `title`, `work_mode`, `salary_annual_eur_min`, `salary_annual_eur_max`, `posted_at` (earliest across postings) |
| classification | `role_id` FK null, `seniority` (intern \| junior \| mid \| senior \| lead \| unknown) |
| filters (derived from all postings at sync) | `is_remote` INT, `italy_eligible` INT |
| lifecycle | `first_seen_at`, `last_seen_at`, `closed_at` null, `updated_at` |
| skills | `skills_status` (pending \| dictionary \| done \| llm_skipped), `skills_content_hash`, `taxonomy_version` null (2026-12-27: the one its skills were read with), `extractor_version` null and `skills_pending_since` (both with [#13](https://github.com/AdrianPaval/jobdash/issues/13)) |

Indexes:
- `(closed_at, first_seen_at DESC)`;
- partial `(first_seen_at DESC) WHERE closed_at IS NULL AND is_remote = 1`;
- partial `(first_seen_at DESC) WHERE closed_at IS NULL AND italy_eligible = 1`;
- `(fingerprint, first_seen_at)`;
- `(role_id, closed_at)`;
- partial `(skills_status, skills_pending_since) WHERE skills_status IN ('pending','dictionary')`.

Rules:
- **Representative:** the richest posting, as defined in ADR 0016 (full description beats a snippet, a salary present wins). When it changes, or its `content_hash` no longer matches `skills_content_hash`, the job returns to `skills_status = pending`.
- **Filters:**
  - `is_remote` = any posting is remote;
  - `italy_eligible` = any posting is located in Italy, or is remote with `eligible_countries` empty, an EU group, or containing `IT`.
  - Both look at the open postings only, while there are any: a closed one no longer says where the job is open (2026-12-27).
  - Global shows all open jobs; `unknown` work mode appears only there.
- **Closing:** a job is closed when all of its postings are closed (`closed_at` = when the last one closed). It reopens when any posting reopens.
- **Attribution** is computed when displayed, from the job's postings plus `core/jobs/attribution.ts`. Nothing is stored for it.

**`job_fts`**: an FTS5 virtual table, `rowid = job.id`, columns `title`, `company`, `role_labels` (EN + IT), `skill_labels` (EN + IT). It holds **open jobs only**. The ingest Workflow upserts rows after extraction and deletes them on close. Descriptions are left out. Drizzle doesn't model virtual tables, so it is created in a hand-written SQL migration and queried through a typed raw-SQL helper.
- **Built 2026-12-27** ([#7](https://github.com/AdrianPaval/jobdash/issues/7)): all four columns exist from the start, because FTS5 can't add one later; the two label columns were filled by [#10](https://github.com/AdrianPaval/jobdash/issues/10): `role_labels` holds the role's two labels, and `skill_labels` every name of every skill, aliases included, so that "k8s" and "nodejs" find their jobs. The tokenizer is `unicode61 remove_diacritics 2` with `+` and `#` as letters, so "C#" and "C++" are words. Each word of a query must start a word of the job. The batch that saves a job indexes it again, and the end of every run repairs the whole index, which covers closed jobs, a rollback and a deploy in between.

### Skills and roles

**`skill`**
`id`, `slug` UNIQUE, `label_en`, `label_it`, `category` (programming_language | framework_library | cloud_platform | database | tool | practice | domain_knowledge | soft_skill | spoken_language), `esco_uri` null, `added_in_taxonomy_version`, `retired_at` null, `created_at`.

**`skill_alias`**
`id`, `skill_id` FK, `alias`, `match_key`, `lang` (en | it | null), `origin` (esco | onet | curated | owner), `is_ambiguous` INT.
Unique `(match_key, skill_id)`. Index `(match_key)`.

**`role`**: a role family, about 40–80 curated rows.
`id`, `slug` UNIQUE, `label_en`, `label_it`, `created_at`, `retired_at` null.

**`role_alias`**: keyword rules for matching titles.
`id`, `role_id` FK, `alias`, `match_key`, `lang`, `origin`. Index `(match_key)`.

How a job gets its role and seniority:
1. The dictionary step matches the title against `role_alias` and parses `seniority` from title keywords.
   - The longest alias in the title wins, looking first at what stands before a comma or a dash. "Junior/Mid" is the lower level; staff, principal and head count as lead (2026-12-27).
2. When that misses, the LLM batch also returns `role` and `seniority` (two extra fields in ADR 0017's output schema).
3. A role that matches nothing becomes an unmapped term.

**`job_skill`**
`job_id` FK (cascade), `skill_id` FK, `importance` (required | preferred | unspecified), `years` null, `method` (dict | llm | both), `mention`.
PK `(job_id, skill_id)`. Index `(skill_id, job_id, weight)`, for insights and scoring: it holds everything the job match reads (2026-12-26, measured in [0020](0020-relevancy-and-market-fit-scoring.md)).

**`unmapped_term`**: one owner review queue for skills and roles.
`id`, `kind` (skill | role), `match_key`, `sample_text`, `seen_count`, `example_job_ids` JSON (≤5), `status` (open | mapped | ignored), `resolved_to_id` null, `first_seen_at`, `last_seen_at`.
Unique `(kind, match_key)`. The admin page shows `open` rows with `seen_count ≥ 3`, with one tab for skills and one for roles.

The taxonomy version (with its source versions) lives in `app_setting`, under `taxonomy`.

**Until the LLM step exists** (2026-12-27, [#13](https://github.com/AdrianPaval/jobdash/issues/13)): `dictionary` is a final status, `job_skill` has no `years`, and `unmapped_term` isn't built. The indexes on `role_id` and `skills_status` come with the first query that needs them: the dictionary step reads about 1,200 jobs once a day.

### Users and access

- **Generated by Better Auth** and not redesigned here: `user` (with the admin plugin's `role`: `admin` = owner, `user` = guest, plus `banned` fields), `session`, `account`, `verification`, `rateLimit`. App tables reference `user.id` with cascade.
- There is no tenant concept. A recruiter's **sandbox** is simply their own guest account.

**`invite`**
`id` text, `code_hash` UNIQUE (the plain code is shown once, never stored), `created_by` FK user, `email` null (if set, only that address can redeem it), `role`, `max_uses` (default 1), `expires_at`, `revoked_at` null, `created_at`. (2026-12-28: there is no `used_count`; the uses are the rows below, counted.)

**`invite_redemption`**
`id` PK, `invite_id` FK (cascade), `user_id` UNIQUE null, `claimed_at`. (Changed 2026-12-28.) The row is written just before the user, with the ID the user will get, so `user_id` can't be a foreign key. `purgeUser` sets it to null: the use stays spent and nothing points at the person. [0021](0021-roles-capabilities-and-invites.md) says which rows count.

**`invite_check`**
`address`, `period_ms`, `started_at`, `count`. PK `(address, period_ms, started_at)`. Wrong invite codes per network address, deleted after a day (2026-12-28).

Default expiry and roles are settled in [0021](0021-roles-capabilities-and-invites.md): `expires_at` is NOT NULL (default 7 days), `role` is `CHECK (role IN ('user','member'))`, and `user.role` may also be `member`. Sandbox seeding and guest lifetime are settled in [0023](0023-recruiter-sandbox-and-guest-lifetime.md), which adds `user.last_active_at`, `sandbox_seed_version`, `welcome_dismissed_at`, `sandbox_resets_on` and `sandbox_resets`.

**GDPR export** is generated on demand as JSON from every user-owned table (`cv`, `cv_skill`, `cv_snapshot`, `cv_import` metadata, `application`, `invite_redemption`, the user's `ai_usage`), plus their R2 originals. Its shape (a domain-shaped ZIP with slugs, ISO times and a generated `CvContent` JSON Schema, each module writing its own section) is fixed in [0026](0026-cv-content-schema-cloning-and-active-cv.md).

### CVs and applications (skeleton)

The CV tables are finished by [0026](0026-cv-content-schema-cloning-and-active-cv.md), the application tables by [0029](0029-application-tracker.md). Where they differ from the skeleton below, they win.

**`cv`**
`id` text, `user_id`, `name`, `target_role_id` null, `target_title` null, `language` (en | it), `content` JSON (one Zod-validated document: profile, experience, education, projects…; the exact schema comes from the CV builder design), `content_schema_version`, `template`, `cloned_from_cv_id` null (set null on delete), `created_at`, `updated_at`. Index `(user_id)`.
- **Clone** = copy the row and its skills, with a new target role.
- **No edit history** is kept.

**`cv_skill`**
`cv_id` FK (cascade), `skill_id` FK, `years` null, `level` null. PK `(cv_id, skill_id)`. Index `(skill_id)`. This is the single home of a CV's skills; `content` doesn't duplicate them.

**`cv_snapshot`**: immutable.
`id` text, `user_id`, `cv_id` null (set null on delete), `content` JSON, `skills` JSON, `language`, `template`, `created_at`. Created when an application is marked as sent, so "which CV did I send" survives later edits or deletion of the CV.

**`cv_import`**
`id` text, `user_id`, `r2_key`, `filename`, `mime`, `size_bytes`, `status` (needs_choice | reading | ready | failed | confirmed), `cv_id` null, `created_at`, plus the attempt, draft and deletion columns listed in [0028](0028-cv-import-pipeline.md).

**Finished by [0026](0026-cv-content-schema-cloning-and-active-cv.md):**
- `cv.content` is the plain-text, versioned `CvContent` schema (basics, summary, experience, education, projects, certifications, `privacyConsent`), upgraded on read. Experience and project entries carry `skillIds` tags, always a subset of `cv_skill`. Spoken languages are `cv_skill` rows.
- `cv` loses `target_title` (`basics.headline` is the printed title). `template` is a CHECK enum.
- `cv_skill.years` is user-entered (0–40) with a suggestion from tagged experience. `level` is CEFR/native, for `spoken_language` skills only.
- **Clone** copies content, skills and template, including into the other language. It is not made active.
- `cv_snapshot` gains `content_schema_version`, `cv_name`, `target_role`, `content_hash`, and unique `(user_id, cv_id, content_hash)` for dedup. It freezes resolved skill labels.
- `cv_import` gains `draft`, `draft_version` and `detected_language`.
- New table **`user_pref`** (`user_id` PK, `active_cv_id` set null on delete, `scope_remote`, `scope_italy`). `invite` gains `lang`.
- Per-role CV and import caps.

**`application`**: also covers saved jobs.
`id` text, `user_id`, `job_id` null, `external_title` null, `external_company` null, `external_url` null, `status`, `cv_snapshot_id` null, `notes`, `applied_at` null, `sort_order` null, `created_at`, `updated_at`.
- Unique `(user_id, job_id)`. SQLite allows many NULLs, so external applications don't collide.
- Index `(user_id, status, sort_order)`.
- A CHECK requires either `job_id` or `external_title`.
- **Saving** a job creates a row with status `saved`.
- A job linked here stays visible to its user after it closes (ADR 0016).

**Finished by [0029](0029-application-tracker.md):**
- `applied_at` is dropped. New columns: `status_since`, `cv_recorded_at`, `next_step_on`, `next_step_label`, `external_closed_on`.
- An external application needs a company as well as a title.
- `cv_snapshot_id` and `cv_recorded_at` arrive with `cv_snapshot` in issue #28 (2026-12-28). SQLite refuses every insert into a table with a foreign key to a missing one, and adding both columns later needs no rebuild.
- New table **`application_event`**: one dated row per move, cascading from `application`.
- `cv` gains `tailored_for_job_id` (P4c).
- Caps per role: 100 / 1,000 / 1,000.

### Insights (skeleton)

**`market_stat`**: long format, written by a daily aggregation step after extraction, kept indefinitely.
`day`, `metric`, `scope` (remote | italy | global), `role_id` null, `skill_id` null, `value` REAL, `sample_size`.
PK `(day, metric, scope, role_id, skill_id)`, with nulls stored as 0 so the key stays unique. The metric catalogue comes from the insights design. New metrics are new `metric` values, not schema changes.

**Finished by [0025](0025-market-insights-catalogue-and-aggregation.md):**
- The PK becomes `(metric, scope, role_id, day, skill_id, bucket)`, and the table gains `bucket` and `version`.
- Scope gains the salary-only values `italy_based` and `remote_italy`.
- A companion table `market_day` is added.
- Skill rows are capped at the top 50 per role × scope, and daily rows are downsampled to weekly after 90 days.
- `job` gains `requisition_key` (company + title, without location; insights count distinct requisitions).
- `posting` gains `is_backlog`, `salary_origin` and `salary_parser_version`.

### Ops and AI

- **`app_setting`**: `key` PK, `value` JSON, `updated_at`. Holds the active AI provider, budgets, taxonomy version and the FX/hours config version.
- **`ai_usage`**: the ledger from ADR 0007. *Built 2027-01-02* ([#13](https://github.com/AdrianPaval/jobdash/issues/13)) with one more column, `payer` (system | admin | member | user): the role that the limits counted the call for. `user_id` becomes null when the account goes, so what a deleted guest spent still counts in the guest pool.
  - `id`, `user_id` null (null for system tasks such as extraction), `task`, `provider`, `model`, `status` (reserved | settled | released), `est_cost_micros`, `actual_cost_micros` null, `input_tokens`, `output_tokens`, `batch_id` null, `created_at`, `settled_at` null.
  - Indexes `(created_at)` and `(user_id, created_at)`.
- ~~**`ai_price`**~~ (not built, 2027-01-02: prices are in code, `core/ai/models.ts`): `model`, `effective_from`, `input_micros_per_mtok`, `output_micros_per_mtok`, `batch_discount_pct`. PK `(model, effective_from)`.

### Entity relationships

```mermaid
erDiagram
  source ||--o{ source_run : "runs in"
  ingest_run ||--o{ source_run : has
  source ||--o{ posting : supplies
  company ||--o{ posting : ""
  company ||--o{ job : ""
  job ||--|{ posting : groups
  posting ||--o| posting_description : has
  job }o--o| role : "classified as"
  job ||--o{ job_skill : requires
  skill ||--o{ job_skill : ""
  skill ||--o{ skill_alias : "known as"
  role ||--o{ role_alias : "known as"
  user ||--o{ cv : owns
  cv ||--o{ cv_skill : lists
  skill ||--o{ cv_skill : ""
  cv |o--o{ cv : "cloned from"
  cv }o--o| role : targets
  user ||--o{ cv_snapshot : owns
  cv |o--o{ cv_snapshot : "frozen as"
  user ||--o{ cv_import : uploads
  user ||--o{ application : tracks
  job |o--o{ application : "applied to"
  application ||--o{ application_event : "moved through"
  job |o--o{ cv : "tailored for"
  cv_snapshot |o--o{ application : "sent with"
  user ||--o{ invite : creates
  invite ||--o{ invite_redemption : ""
  user ||--o{ invite_redemption : ""
  user |o--o{ ai_usage : spends
```

### Lifecycles

```mermaid
stateDiagram-v2
  direction LR
  state "Posting / Job" as P {
    [*] --> open
    open --> closed: expired, 410, status closed,\nabsent from N ok runs, 60 days unseen
    closed --> open: reappears (reopened_count + 1)
  }
```
A job is `open` while any of its postings is open.

```mermaid
stateDiagram-v2
  direction LR
  [*] --> pending: new job or content changed
  pending --> dictionary: dictionary step
  dictionary --> done: LLM batch applied
  dictionary --> llm_skipped: over budget for 7 days
  done --> pending: representative or content changed
  llm_skipped --> pending: representative or content changed
```

```mermaid
stateDiagram-v2
  direction LR
  state "Sent states (any move between them)" as Sent {
    applied
    interviewing
    offer
    rejected
    withdrawn
  }
  [*] --> saved
  [*] --> applied
  saved --> applied
  applied --> saved: not sent after all
```
The application states are final, fixed by [0029](0029-application-tracker.md).

## Alternatives considered

- **Merge duplicate postings into one row.** Rejected in ADR 0016. Here, skills and applications also hang off `job` so that every source keeps its own record.
- **Skills on each posting.** Rejected: duplicated extraction cost, and different skill sets for the same job.
- **`eligible_countries` join table** or JSON queries in filters. Rejected: two derived, indexed flags answer the only filters we have.
- **Full CV version history.** Rejected: snapshots at application time answer the real question at a fraction of the complexity.
- **Separate saved-jobs table.** Rejected: saving is the first state of an application.
- **One table per insight metric.** Rejected for now: the catalogue isn't decided, and the long format absorbs new metrics without migrations.
- **UUIDs everywhere** or **integers everywhere.** Rejected: integers suit the high-volume catalog, and random IDs protect user-owned URLs.
- **FTS over descriptions.** Rejected: noisy, large, and descriptions are pruned anyway.

## Consequences

- ADR 0017's LLM output schema gains `role` and `seniority`. The dictionary step also matches roles.
- Build-time task: curate the `role` seed list (~40–80 families with EN/IT aliases), alongside the skill seed list.
- The `job_fts` migration and its upkeep are hand-written SQL, covered by integration tests against local D1.
- Every user-owned query goes through the data-access layer. A lint rule or code-review check rejects direct table access from routes.
- Still to finish, in their own designs: the CV `content` schema is settled in [0026](0026-cv-content-schema-cloning-and-active-cv.md); final application states and ordering are settled in [0029](0029-application-tracker.md); the `market_stat` metric catalogue; sandbox seeding is settled in [0023](0023-recruiter-sandbox-and-guest-lifetime.md) (invite expiry and roles in [0021](0021-roles-capabilities-and-invites.md)). Scoring is settled in [0020](0020-relevancy-and-market-fit-scoring.md). It adds `job_skill.weight` and `job.skill_weight_total`/`skill_count`/`scoring_version`, plus three required `market_stat` metrics. It adds no cache table (settled 2026-12-26).
