const LOCALES: Record<string, string> = { en: "en-GB", it: "it-IT" };

/** A moment such as "23 Dec 2026, 04:17". In Rome's time too. */
export const formatTime = (date: Date, language: string) =>
  new Intl.DateTimeFormat(LOCALES[language], {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Rome",
  }).format(date);

/** A day such as "23 Dec 2026" or "23 dic 2026". In Rome's time, because Workers run in UTC. */
export const formatDate = (date: Date, language: string) =>
  new Intl.DateTimeFormat(LOCALES[language], {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Europe/Rome",
  }).format(date);

/** A time such as "18:40". In Rome's time too. */
export const formatClock = (date: Date, language: string) =>
  new Intl.DateTimeFormat(LOCALES[language], {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Rome",
  }).format(date);

/** A day of this year or the last, such as "23 Dec" or "23 dic". In Rome's time too. */
export const formatDay = (date: Date, language: string) =>
  new Intl.DateTimeFormat(LOCALES[language], {
    day: "numeric",
    month: "short",
    timeZone: "Europe/Rome",
  }).format(date);
