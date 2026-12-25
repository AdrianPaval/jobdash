Type: grilling
Status: resolved
Assignee: claude (session 2026-12-23)
Blocked by: 09
Map: ../map.md

# Decide relevancy and market-fit scoring

## Question

Given the skill model in ADR 0017 (curated skills with categories, posting skills with `importance` and `years`, user-confirmed CV skills), how is:

- a **job scored against a CV**, which drives match highlighting and the ordered "apply next" list;
- a **CV scored against a job title's market demand**, which drives the market-fit score and the ranked skill-gap list?

The answer should cover:

- weights: required vs preferred vs unspecified, category down-weighting (soft skills, spoken languages), and recency;
- how years of experience count;
- how the pool of postings for a job title is defined;
- where scores are computed and cached within D1 limits;
- how scores are explained in the UI.

## Answer

Resolved 2026-12-23 by grilling with the owner. The owner accepted every recommendation. Full record: [ADR 0020](../../adr/0020-relevancy-and-market-fit-scoring.md).

- **Skill weight** = importance (required 2, preferred 1, unspecified 1) × category factor (technical 1.0, domain knowledge and spoken language 0.5, soft skill 0.25). Exact skill matches only. The config is versioned in code (`scoring_version`); Claude chose this default and the owner can change it.
- **Job match** = matched weight ÷ total weight, skills only. A missing required skill is a red chip, not a cap, and a missing required spoken language keeps its red chip. Years only add a ⚠ hint. Jobs with fewer than 3 skills or still `pending` show "—" and sort last. No recency in the score.
- **Market-fit:**
  - Pool: target role, first seen in the last 90 days, open and closed jobs, split by scope, no seniority filter.
  - Score: weighted demand share over the top 30 skills.
  - Gap list: missing skills ranked by demand, with shares.
  - Shows "not enough data" when the pool is under 30 jobs or the CV has no curated target role.
- **Compute:**
  - Job match is live SQL over a precomputed `job_skill.weight` and `job.skill_weight_total`, with no per-CV cache. A `job_cv_score` table is the fallback if Phase 0 measures the query as slow.
  - Market-fit is computed on request from new `market_stat` metrics: `skill_demand`, `skill_required_share` and `pool_size`.
- **UI:**
  - The detail panel says "Matches X of Y required · A of B preferred", with a "How is this calculated?" popover.
  - The CV page has a market-fit card with sample size, the gap list and the covered list.
  - The About page explains the formula in both languages.
