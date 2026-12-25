# 0020. Scoring: weighted skill coverage for job match and market-fit, computed live from precomputed weights

- Status: Accepted, pending verification in Phase 0 (scoring config moves to `core/scoring` per [0022](0022-module-boundaries-and-folder-layout.md); pool counting amended by [0025](0025-market-insights-catalogue-and-aggregation.md); `target_title` dropped and scoring takes a `CvProfile` value per [0026](0026-cv-content-schema-cloning-and-active-cv.md))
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
- Only an **exact skill match** counts. There is no credit for related skills (Next.js doesn't count toward React).
- The weights, factors and thresholds live **in code**, as one versioned scoring config in the shared `db` package with unit tests. Changing it bumps `scoring_version`.

### Job match
- **Match % = Σ weight of the job's skills that are on the CV ÷ Σ weight of all the job's skills.** Only skills count: no role, seniority, location, salary or recency.
- A missing required skill doesn't cap or zero the score. It shows as a red chip.
  - Exception: a missing **required spoken language** keeps its red chip despite the language's low weight, because it is often a dealbreaker.
- **Years** never change the score. When the CV's years for a skill are fewer than the job asks, the chip shows a ⚠ hint ("asks 5y · CV 3y"). A CV skill with no years counts as a match with no hint.
- **Not enough data:** a job with fewer than **3 skills**, or still `skills_status = pending`, shows **"—"** with a tooltip and sorts last under best match. Jobs at the `dictionary` stage are scored. Their skills are all `unspecified`, so the score is the plain share of skills covered.
- Freshness is not part of the score. It stays a separate sortable column and the "new" badge.

### Market-fit
- **Pool:** jobs with `role_id = cv.target_role_id` **first seen in the last 90 days, open or closed**, split by **scope** (Remote, Italy, Global). Seniority isn't filtered.
  - *Amended by [0025](0025-market-insights-catalogue-and-aggregation.md):* the pool counts **requisitions** (`COUNT(DISTINCT job.requisition_key)`, so a multi-city job counts once, at its highest importance per skill), and leaves out `skills_status = pending`. `skill_required_share` uses `done` requisitions only. The 30-job minimum lives in the threshold config shared with `core/insights`, and an insufficient pool reaches market-fit as `{ status: 'insufficient', n }`. The UI defaults to the scope that matches the user's current Remote/Italy toggles and can switch it.
- **Demand of a skill** = its importance-weighted share of pool jobs (required 2, else 1) × its category factor.
- **Market-fit % = covered demand ÷ total demand, over the top 30 skills by demand.** Years are ignored.
- **Skill-gap list:** the CV's missing skills from that top 30, ranked by demand, each with its share ("asked in 42% of Frontend Developer jobs, 61% of them as required"). A "covered" list shows the rest.
- **Not enough data** when the pool has fewer than **30 jobs**, or the CV has no `target_role_id`, with a prompt to pick a role. ([0026](0026-cv-content-schema-cloning-and-active-cv.md) drops `target_title`; the printed title is `basics.headline`.) The sample size is always shown.

### Where scores are computed
- **Job match: live SQL with no per-CV cache.**
  - At extraction time, the ingest Workflow writes `job_skill.weight` and, on `job`: `skill_weight_total`, `skill_count` and `scoring_version`.
  - At read time, one aggregate reads only the matched rows through the existing `(skill_id)` index: `SELECT job_id, SUM(weight) … WHERE skill_id IN (<active CV's skills>) GROUP BY job_id`, divided by `skill_weight_total`.
  - A CV skill list over ~90 IDs is passed as a JSON array (`json_each`) so the statement stays under 100 bound parameters.
  - Nothing needs invalidating when a CV changes. Search sort, the Apply next list and "Re-sort by match" all use the same query.
  - When `scoring_version` changes, the next nightly run recomputes the weights over open jobs, in chunked `db.batch()` writes. Closed jobs keep their frozen weights.
  - **Fallback**, only if Phase 0 measures the query as too slow: a `job_cv_score` cache table keyed `(cv_id, job_id)`, refreshed when a CV's skills change and nightly for new jobs.
- **Market-fit: on request from `market_stat`.**
  - The daily aggregation step writes **`skill_demand`** (the weighted share), **`skill_required_share`** (per role × skill × scope) and **`pool_size`** (per role × scope, `skill_id` = 0), all over the rolling 90 days.
  - A request reads at most a few hundred rows and computes the score in TypeScript. Nothing is stored per CV.

### Explanation in the UI (EN/IT)
- **Job detail panel:** "Matches 4 of 5 required · 2 of 6 preferred" above the ✓/✗ chips, with ⚠ years hints and a "How is this calculated?" popover listing the weights. Apply next rows show the same one-line reason.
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
- **To verify in Phase 0:** the job-match aggregate's latency on local and remote D1 with a realistic seed (~20k open jobs, a 40-skill CV), sorted and paginated over an FTS result set. If it is too slow, adopt the `job_cv_score` fallback.
