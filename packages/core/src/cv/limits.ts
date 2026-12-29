import { LANGUAGE_LEVELS, MAX_SKILL_YEARS } from "@jobdash/db/schema/cv";
import type { Role } from "../access/index";

/**
 * How many CVs each role may keep (ADR 0026). In code until the owner has a page to change caps on
 * (issue #13); `app_setting` is their home from then on.
 */
export const CV_CAPS: Record<Role, number> = { user: 5, member: 20, admin: 50 };

export const MAX_CV_SKILLS = 80;
export const MAX_CV_NAME = 80;

/** What the form has to know. A page hands it over: client code can't load the schemas. */
export const CV_LIMITS = {
  name: MAX_CV_NAME,
  skills: MAX_CV_SKILLS,
  years: MAX_SKILL_YEARS,
  levels: LANGUAGE_LEVELS,
};
export type CvLimits = {
  name: number;
  skills: number;
  years: number;
  levels: readonly (typeof LANGUAGE_LEVELS)[number][];
};
