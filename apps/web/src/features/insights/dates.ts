import { formatDate } from "@/i18n/format-date";

/** The days of the numbers are UTC ones. Noon is the same day in Rome. */
export const noon = (day: string) => new Date(`${day}T12:00:00Z`);

export const dateOf = (day: string, locale: string) => formatDate(noon(day), locale);
