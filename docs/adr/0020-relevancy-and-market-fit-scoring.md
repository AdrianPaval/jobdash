# 0020. Scoring: weighted skill coverage for job match and market-fit, computed live from precomputed weights

- Status: Accepted (verified 2026-12-26 and 2026-12-28, see Verified below; scoring config moves to `core/scoring` per [0022](0022-module-boundaries-and-folder-layout.md); pool counting amended by [0025](0025-market-insights-catalogue-and-aggregation.md); `target_title` dropped and scoring takes a `CvProfile` value per [0026](0026-cv-content-schema-cloning-and-active-cv.md))
- Date: 2026-12-23

## Context

Two scores depend on the skill model in [0017](0017-skill-extraction-and-normalization.md) and the tables in [0018](0018-core-data-model.md):

- the **job match** (job × active CV). It drives the match % column, the default "best match" sort, ✓/✗ highlighting, the Apply next reason and "Re-sort by match" ([Prototype the dashboard and job search UX](../planning/issues/10-dashboard-search-ux.md));
- the **market-fit score** (CV × its target role's market demand), with a ranked skill-gap list.

What the data gives us:

- `job_skill` carries `importance` (required | preferred | unspecified) and a sparse, noisy `years`. Jobs that only went through the dictionary step have every skill `unspecified`.
- `cv_skill` is user-confirmed, with optional `years` (user-entered, with a suggestion from tagged experience dates, [0026](0026-cv-content-schema-cloning-and-active-cv.md)). Scoring receives the CV as a `CvProfile` value (`cvId`, `targetRoleId`, `skills: {skillId, years}[]`) and never reads CV tables; the active CV's profile is resolved once per request in `core.as(actor)` (0026).
- There are few users and CVs, and open jobs number in the low tens of thousands.
- D1 has no transactions and limits a statement to 100 bound parameters.

Decided in [Decide relevancy and market-fit scoring](../planning/issues/14-relevancy-and-market-fit-scoring.md).

## Decision

### Skill weight (shared by both scores)
- **weight = importance weight × category factor.**
  - Importance weight: required **2**, preferred **1**, unspecified **1**.
  - Category factor: **1.0** for programming language, framework/library, cloud/platform, database, tool and practice; **0.5** for domain knowledge and spoken language; **0.25** for soft skill.
- **Worked example** (2026-12-27): the dictionary finds TypeScript, React, PostgreSQL and Agile (1 each), English (0.5) and teamwork (0.25) in a job. Its `skill_count` is **6** and its `skill_weight_total` **4.75**. A CV then matches it like this (2026-12-28):

  | On the CV | Covered | Match |
  |---|---|---|
  | all six | 4.75 | 100% |
  | all but teamwork | 4.5 | 95% |
  | TypeScript, React, English | 2.5 | 53% |
  | teamwork only | 0.25 | 5% |
  | none of them | 0 | 0% |
- Only an **exact skill match** counts. There is no credit for related skills (Next.js doesn't count toward React).
- The weights, factors and thresholds live **in code**, as one versioned scoring config in the shared `db` package with unit tests. Changing it bumps `scoring_version`.

### Job match
- **Match % = Σ weight of the job's skills that are on the CV ÷ Σ weight of all the job's skills.** Only skills count: no role, seniority, location, salary or recency.
- **Rounding** (2026-12-28): shown to the nearest whole number, halves up. Sorting uses the unrounded value; equal matches come newest first.
- A missing required skill doesn't cap or zero the score. It shows as a red chip.
  - Exception: a missing **required spoken language** keeps its red chip despite the language's low weight, because it is often a dealbreaker.
- **Years** never change the score. When the CV's years for a skill are fewer than the job asks, the chip shows a ⚠ hint ("asks 5y · CV 3y"). A CV skill with no years counts as a match with no hint.
- **Not enough data:** a job with fewer than **3 skills**, or still `skills_status = pending`, shows **"—"** with a tooltip and sorts last under best match, in both directions. Jobs at the `dictionary` stage are scored. Their skills are all `unspecified`, so the score is the plain share of skills covered.
- Freshness is not part of the score. It stays a separate sortable column and the "new" badge.

### Market-fit
- **Pool:** jobs with `role_id = cv.target_role_id` **first seen in the last 90 days, open or closed**, split by **scope** (Remote, Italy, Global). Seniority isn't filtered.
  - *Amended by [0025](0025-market-insights-catalogue-and-aggregation.md):* the pool counts **requisitions** (`COUNT(DISTINCT job.requisition_key)`, so a multi-city job counts once, at its highest importance per skill), and leaves out `skills_status = pending`. `skill_required_share` uses `done` requisitions only. The 30-job minimum lives in the threshold config shared with `core/insights`, and an insufficient pool reaches market-fit as `{ status: 'insufficient', n }`. The UI defaults to the scope that matches the user's current Remote/Italy toggles and can switch it.
- **Demand of a skill** = its importance-weighted share of pool jobs (required 2, else 1) × its category factor.
- **Market-fit % = covered demand ÷ total demand, over the top 30 skills by demand.** Years are ignored.
  - *Worked example* (2026-12-31): the jobs ask for Python (39%), Java (31%), TypeScript (23%) and English (25%, which counts half). A CV with TypeScript and English covers 35.5 of 105.5: **34%**. Shown to the nearest whole number, halves up.
  - *Until [#13](https://github.com/AdrianPaval/jobdash/issues/13)* no job says what it requires, so every mention weighs 1, and a gap shows only its share of jobs. The figures change when required skills start to count double.
- **Skill-gap list:** the CV's missing skills from that top 30, ranked by demand, each with its share ("asked in 42% of Frontend Developer jobs, 61% of them as required"). A "covered" list shows the rest.
- **Not enough data** when the pool has fewer than **30 jobs**, or the CV has no `target_role_id`, with a prompt to pick a role. ([0026](0026-cv-content-schema-cloning-and-active-cv.md) drops `target_title`; the printed title is `basics.headline`.) The sample size is always shown.

### Where scores are computed
- **Job match: live SQL with no per-CV cache.**
  - At extraction time, the ingest Workflow writes `job_skill.weight` and, on `job`: `skill_weight_total`, `skill_count` and `scoring_version`.
  - At read time, one aggregate reads only the matched rows through the `(skill_id, job_id, weight)` index: `SELECT job_id, SUM(weight) … WHERE skill_id IN (<active CV's skills>) GROUP BY job_id`, divided by `skill_weight_total`.
  - A CV skill list over ~90 IDs is passed as a JSON array (`json_each`) so the statement stays under 100 bound parameters.
  - Nothing needs invalidating when a CV changes. Search sort, the Apply next list and "Re-sort by match" all use the same query.
  - Sorting by match first picks the jobs of the page, by ID and match alone, and then reads those in full (2026-12-28, see Verified below). In any other order no aggregate runs: a job's match comes from its own skills, which the row shows anyway.
  - When `scoring_version` changes, the next nightly run recomputes the weights over open jobs, in chunked `db.batch()` writes. Closed jobs keep their frozen weights.
  - The fallback, a `job_cv_score` cache table keyed `(cv_id, job_id)`, isn't used: the query is fast enough (2026-12-26, see Verified below).
- **Market-fit: on request from `market_stat`.**
  - The daily aggregation step writes **`skill_demand`** (the weighted share), **`skill_required_share`** (per role × skill × scope) and **`pool_size`** (per role × scope, `skill_id` = 0), all over the rolling 90 days.
  - A request reads at most a few hundred rows and computes the score in TypeScript. Nothing is stored per CV.

### Explanation in the UI (EN/IT)
- **Job detail panel:** "Matches 4 of 5 required · 2 of 6 preferred" above the ✓/✗ chips, with ⚠ years hints and a "How is this calculated?" popover listing the weights. Apply next rows show the same one-line reason. "Re-sort by match" keeps the current order between equal scores.
  - *Until [#13](https://github.com/AdrianPaval/jobdash/issues/13) finds out which skills are required (2026-12-28):* the line is "Matches 3 of 6 skills", without red chips or years hints. The weights fold out in place, in a `<details>` and not a popover.
- **CV page:** a market-fit card ("Frontend Developer · Remote · 214 jobs · last 90 days"), the ranked gap list with demand shares, and the covered list. The scope can be switched.
- **About page:** a bilingual "How scoring works" section describing this formula. It doubles as portfolio material.

## Alternatives considered

- **Role, seniority or location inside the match %.** Rejected: one number would mix meanings. Location is already a filter.
- **Hard gate on missing required skills** (cap or zero). Rejected: required flags come from a noisy LLM, so red chips warn without hiding jobs.
- **Credit for years** (partial or all-or-nothing). Rejected: `years` is sparse and noisy on both sides. A visible hint is more honest.
- **Related-skill credit.** Deferred: it needs a hand-curated relation table that ADR 0017 doesn't have.
- **Time decay in either score.** Rejected: the 90-day pool window already handles recency for market-fit, and job age is its own column.
- **Precomputed `job_cv_score` table from day one.** Deferred to a measured fallback: it needs invalidation on every CV edit and grows with open jobs × CVs.
- **Market-fit over all skills.** Rejected: the long tail of rare skills would swamp the score. Top 30 keeps it about what the market mostly asks for.

## Consequences

- [0018](0018-core-data-model.md) gains, through an expand migration: `job_skill.weight` REAL; and on `job`: `skill_weight_total` REAL, `skill_count` INT and `scoring_version` INT.
- The market insights catalogue **must** include `skill_demand`, `skill_required_share` and `pool_size` per role × skill × scope over a rolling 90 days.
- Golden-fixture unit tests cover the scoring config and both formulas. They run in CI.
- **Decided 2026-12-26: no cache table.** The latency check passed once the index covered the query, see below. [#11](https://github.com/AdrianPaval/jobdash/issues/11) repeats it on the fixture catalog.

## Verified (2026-12-28)

[#11](https://github.com/AdrianPaval/jobdash/issues/11) ran the real search with `pnpm bench:match`: 20,000 open jobs of the fixture catalog with 163,708 `job_skill` rows, and CVs with the catalog's most used skills. Remote was a D1 database in WEUR, made for this and deleted. SQL time is the sum over all of a search's statements, reading the CV included, as the median of 7 runs.

| Search | Hits | `rows_read`, 40 skills | Remote, 40 skills | Remote, 120 skills | Local, 40 skills | Local, 120 skills |
|---|---|---|---|---|---|---|
| none | 20,000 | 442,331 | **143 ms** | 211 ms | 356 ms | 323 ms |
| "developer" | 2,549 | 308,869 | **98 ms** | 167 ms | 268 ms | 236 ms |
| "frontend" | 526 | 291,004 | **74 ms** | 153 ms | 167 ms | 207 ms |
| "security analyst" | 1,240 | 297,048 | **110 ms** | 159 ms | 145 ms | 254 ms |

- **This confirms the figures of 2026-12-26**, and no cache table is needed. All 56 searches ran back to back without D1 refusing one.
- **The order of the work matters.** Reading every found job in full before sorting took 651 ms locally with 40 skills and 1,482 ms with 120, for a search without words. Hence the two steps.

## Verified (2026-12-26)

The query above, sorted by match and paginated over an FTS5 result, with the total count. The seed was made up and is deleted: 20,000 open jobs, 250,356 `job_skill` rows and a 40-skill CV. Remote is the preview D1 (region WEUR). Times are SQL time (`meta.duration`), the median of 5 to 7 runs.

| Search | Hits | `rows_read` | Remote, index `(skill_id)` | Remote, index `(skill_id, job_id, weight)` | Local, `(skill_id)` | Local, wider index |
|---|---|---|---|---|---|---|
| none | 20,000 | 358,212 | 281 ms | **131 ms** | 533 ms | 202 ms |
| "developer" | 5,962 | 294,213 | 258 ms | **113 ms** | 426 ms | 84 ms |
| "frontend" | 4,519 | 285,671 | 226 ms | **108 ms** | 514 ms | 101 ms |
| "security analyst" | 83 | 259,051 | 216 ms | **91 ms** | 508 ms | 53 ms |

- **The index decides it.** With `(skill_id)` alone, every matched row needs a second lookup in the table. The local figures for the wider index also had `WITHOUT ROWID`; the remote ones didn't, so it isn't needed.
- **With `(skill_id)` alone, D1 refused searches sent back to back:** "D1 DB is overloaded. Too many resources consumed within a 10 second window". With the wider index, 25 in a row passed.
- **A 120-skill CV** takes 143 to 211 ms on remote with the wider index.
- **The whole call** took about 100 ms more than the SQL, measured from Italy and not from a Worker.
- **Narrow searches can be faster still.** Reading only the found jobs' own skills took 4 ms and 24,664 rows for "security analyst", but it reads more rows than the query above for a broad search. Not adopted: one query is simpler, and fast enough.
