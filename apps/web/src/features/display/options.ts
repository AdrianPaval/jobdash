export const LOCALES = ["en", "it"] as const;
export type Locale = (typeof LOCALES)[number];

export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

export type DisplaySettings = { locale: Locale; theme: Theme };
