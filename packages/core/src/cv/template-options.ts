import { z } from "zod";

/** What a user chose about their CV's template (ADR 0026). */
export const CvTemplateOptions = z.object({ techLine: z.boolean(), skillYears: z.boolean() });
export type CvTemplateOptions = z.infer<typeof CvTemplateOptions>;

export const DEFAULT_TEMPLATE_OPTIONS: CvTemplateOptions = { techLine: true, skillYears: false };

/** Null when what is stored can't be read. */
export function readTemplateOptions(stored: string): CvTemplateOptions | null {
  try {
    return CvTemplateOptions.parse(JSON.parse(stored));
  } catch {
    return null;
  }
}
