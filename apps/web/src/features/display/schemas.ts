import "server-only"; // Zod tries `eval` when it loads, and our CSP reports that in a browser (ADR 0015)
import { z } from "zod";
import { LOCALES, THEMES } from "./options";

export const localeSchema = z.enum(LOCALES);
export const themeSchema = z.enum(THEMES);

/** What `/api/display` takes: one choice at a time. */
export const displaySettingSchema = z.union([
  z.strictObject({ locale: localeSchema }),
  z.strictObject({ theme: themeSchema }),
]);
