import type { EXTRACTION_METHODS, IMPORTANCES } from "@jobdash/db/schema/jobs";
import type { SKILL_CATEGORIES } from "@jobdash/db/schema/skills";

export type Importance = (typeof IMPORTANCES)[number];
export type SkillCategory = (typeof SKILL_CATEGORIES)[number];
export type ExtractionMethod = (typeof EXTRACTION_METHODS)[number];

/** Raise it with every change below: the next run then weighs the open jobs again (ADR 0020). */
export const SCORING_VERSION = 1;

const IMPORTANCE_WEIGHT: Record<Importance, number> = { required: 2, preferred: 1, unspecified: 1 };
const CATEGORY_FACTOR: Record<SkillCategory, number> = {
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
