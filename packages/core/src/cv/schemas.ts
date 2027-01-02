import {
  CV_LANGUAGES,
  CV_TEMPLATES,
  LANGUAGE_LEVELS,
  MAX_SKILL_YEARS,
} from "@jobdash/db/schema/cv";
import { z } from "zod";
import { CvContent, CvLists } from "./content";
import { MAX_CV_NAME, MAX_CV_SKILLS } from "./limits";
import { CvTemplateOptions } from "./template-options";

const name = z.string().trim().max(MAX_CV_NAME);
const language = z.enum(CV_LANGUAGES);
const targetRoleId = z.number().int().positive().nullable();
const skillId = z.number().int().positive();

export const cvIdSchema = z.object({ id: z.string().min(1).max(64) });

/** Without a name, a CV is called after its role and language. */
export const newCvSchema = z.object({ name, language, targetRoleId });
export type NewCv = z.infer<typeof newCvSchema>;

/** A copy of one's own CV. */
export const cvCopySchema = cvIdSchema.extend({ name: name.min(1), language, targetRoleId });
export type CvCopy = z.infer<typeof cvCopySchema>;

export const cvSkillSchema = z.object({
  skillId,
  /** 0 is under a year. */
  years: z.number().int().min(0).max(MAX_SKILL_YEARS).nullable(),
  /** For a spoken language only. */
  level: z.enum(LANGUAGE_LEVELS).nullable(),
});
export type CvSkillInput = z.infer<typeof cvSkillSchema>;

const { basics, summary, privacyConsent } = CvContent.shape;
const { fullName, headline, email, phone, location } = basics.shape;
/** What is written on the page, field by field, so that two saves only meet in the same field. A list is one. */
const cvTextSchema = z
  .object({
    fullName,
    headline,
    email,
    phone,
    city: location.shape.city,
    summary,
    privacyConsent,
    ...CvLists.shape,
  })
  .partial();
export type CvText = z.infer<typeof cvTextSchema>;

/** Only what changed. It says how things should be, so sending it twice is safe. */
export const cvChangesSchema = cvIdSchema.extend({
  name: name.min(1).optional(),
  language: language.optional(),
  targetRoleId: targetRoleId.optional(),
  template: z.enum(CV_TEMPLATES).optional(),
  templateOptions: CvTemplateOptions.optional(),
  /** Puts the translate notice away. Only a copy brings it. */
  needsTranslation: z.literal(false).optional(),
  text: cvTextSchema.optional(),
  setSkills: z.array(cvSkillSchema).max(MAX_CV_SKILLS).optional(),
  removeSkills: z.array(skillId).max(MAX_CV_SKILLS).optional(),
});
export type CvChanges = z.infer<typeof cvChangesSchema>;
