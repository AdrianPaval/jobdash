import "server-only"; // Zod tries `eval` when it loads, and our CSP reports that in a browser (ADR 0015)
import { z } from "zod";
import { LOCALES, THEMES } from "./options";

export const localeSchema = z.enum(LOCALES);
export const themeSchema = z.enum(THEMES);

/** What `/api/preferences` takes: one choice, or both. */
export const preferencesSchema = z.strictObject({
  locale: localeSchema.optional(),
  theme: themeSchema.optional(),
});
