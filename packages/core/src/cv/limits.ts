import { LANGUAGE_LEVELS, MAX_SKILL_YEARS } from "@jobdash/db/schema/cv";
import type { Role } from "../access/index";

/**
 * How many CVs each role may keep (ADR 0026). In code until the owner has a page to change caps on
 * (issue #13); `app_setting` is their home from then on.
 */
export const CV_CAPS: Record<Role, number> = { user: 5, member: 20, admin: 50 };

export const MAX_CV_SKILLS = 80;
export const MAX_CV_NAME = 80;

/** The most characters of each text on the page (ADR 0026). */
export const CV_TEXT_LIMITS = {
  fullName: 100,
  headline: 120,
  email: 254,
  phone: 40,
  city: 100,
  summary: 1200,
};
/** Zod's own rule. Written out, because the editor checks an address too and can't load Zod. */
export const EMAIL =
  /^(?!\.)(?!.*\.\.)([A-Za-z0-9_'+\-.]*)[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/;

/** What the editor has to know. A page hands it over: client code can't load the schemas. */
export const CV_LIMITS = {
  name: MAX_CV_NAME,
  skills: MAX_CV_SKILLS,
  years: MAX_SKILL_YEARS,
  levels: LANGUAGE_LEVELS,
  text: CV_TEXT_LIMITS,
  email: EMAIL.source,
};
export type CvLimits = {
  name: number;
  skills: number;
  years: number;
  levels: readonly (typeof LANGUAGE_LEVELS)[number][];
  text: typeof CV_TEXT_LIMITS;
  /** What an email address looks like, as the source of a regular expression. */
  email: string;
};
