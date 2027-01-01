import type { IMPORTANCES } from "@jobdash/db/schema/jobs";
import type { SKILL_CATEGORIES } from "@jobdash/db/schema/skills";

export type Importance = (typeof IMPORTANCES)[number];
export type SkillCategory = (typeof SKILL_CATEGORIES)[number];

/**
 * Raise it with every change below: the next run then weighs the open jobs again (ADR 0020). Search
 * explains the weights in words, so change `jobs.how` in the messages too.
 */
export const SCORING_VERSION = 1;

/**
 * A job with fewer skills has no match: a percentage would say more than we know. It counts when a job
 * is read, so changing it needs no new version, only new words in `jobs.how`.
 */
export const MIN_SKILLS = 3;

/**
 * The least that a market number must be worked out from. Below it, `core` says how many there were and
 * keeps the number to itself (ADR 0025). The insights and market fit share these.
 */
export const MIN_SAMPLE = {
  /** Requisitions in a pool. */
  pool: 30,
  /** Requisitions that name the skill and whose importance was read. */
  requiredShare: 10,
  /** Requisitions that say what they pay. */
  salaries: 30,
} as const;

/** Market fit counts only this many skills of a role, those with the most demand (ADR 0020). */
export const FIT_SKILLS = 30;

export const IMPORTANCE_WEIGHT: Record<Importance, number> = {
  required: 2,
  preferred: 1,
  unspecified: 1,
};
export const CATEGORY_FACTOR: Record<SkillCategory, number> = {
  programming_language: 1,
  framework_library: 1,
  cloud_platform: 1,
  database: 1,
  tool: 1,
  practice: 1,
  domain_knowledge: 0.5,
  spoken_language: 0.5,
  soft_skill: 0.25,
};

/** How much one skill counts in a job. */
export const weightOf = (importance: Importance, category: SkillCategory) =>
  IMPORTANCE_WEIGHT[importance] * CATEGORY_FACTOR[category];

/** What a job stores about all its skills. */
export const skillTotals = (weights: number[]) => ({
  skillCount: weights.length,
  skillWeightTotal: weights.reduce((sum, weight) => sum + weight, 0),
});
