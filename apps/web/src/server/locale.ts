import "server-only";
import { headers } from "next/headers";

export type Locale = "en" | "it";

/** The browser's first language. The switch and its cookie (ADR 0008) arrive with the app shell. */
export async function getLocale(): Promise<Locale> {
  return /^\s*it\b/i.test((await headers()).get("accept-language") ?? "") ? "it" : "en";
}
