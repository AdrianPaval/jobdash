const LOCALES: Record<string, string> = { en: "en-GB", it: "it-IT" };

/** A day such as "23 Dec 2026" or "23 dic 2026". In Rome's time, because Workers run in UTC. */
export const formatDate = (date: Date, language: string) =>
  new Intl.DateTimeFormat(LOCALES[language], {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Europe/Rome",
  }).format(date);
