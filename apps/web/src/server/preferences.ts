import "server-only";
import { cookies, headers } from "next/headers";
import type { Locale, Theme } from "@/features/preferences/options";
import { localeSchema, themeSchema } from "@/features/preferences/schemas";

/** The language chosen in the app, or else the browser's first one. */
export async function getLocale(): Promise<Locale> {
  const chosen = localeSchema.safeParse((await cookies()).get("locale")?.value);
  if (chosen.success) return chosen.data;
  return /^\s*it\b/i.test((await headers()).get("accept-language") ?? "") ? "it" : "en";
}

export async function getTheme(): Promise<Theme> {
  return themeSchema.catch("system").parse((await cookies()).get("theme")?.value);
}
