type Tagged = { skillIds: number[] };
/** "2023-04", or "2019" when the month isn't known. A null end is "present". */
type Dated = { start: string | null; end: string | null };

/** How many of the jobs and projects are tagged with a skill. */
export const usesOf = (
  { experience, projects }: { experience: Tagged[]; projects: Tagged[] },
  skillId: number,
) => {
  const count = (entries: Tagged[]) =>
    entries.filter(({ skillIds }) => skillIds.includes(skillId)).length;
  return { roles: count(experience), projects: count(projects) };
};

/** Months since the year 0. A year alone is its first month or its last one. */
function monthOf(date: string, monthIfNone: number) {
  const [year = 0, month = monthIfNone] = date.split("-").map(Number);
  return year * 12 + month;
}

/**
 * The years that the dates of the tagged jobs come to (ADR 0026): whole years only, so 0 is under a year.
 * Months that overlap count once, and what is still to come doesn't count. Null without a tagged job that
 * has a start. Without Zod, because the editor works it out while the CV is written. Only the user
 * writes the years of a skill: this is an offer.
 */
export function suggestYears(
  experience: (Tagged & Dated)[],
  skillId: number,
  /** Such as "2026-12", and the most years that a skill can have. */
  { today, max }: { today: string; max: number },
): { years: number; roles: number } | null {
  const now = monthOf(today, 12);
  const ranges = experience
    .flatMap(({ start, end, skillIds }) => {
      if (start === null || !skillIds.includes(skillId)) return [];
      const from = monthOf(start, 1);
      const to = Math.min(end === null ? now : monthOf(end, 12), now);
      return from <= to ? [{ from, to }] : [];
    })
    .sort((a, b) => a.from - b.from);
  if (ranges.length === 0) return null;
  let months = 0;
  let counted = 0;
  for (const { from, to } of ranges) {
    // Both the first and the last month were worked.
    months += Math.max(0, to - Math.max(from, counted + 1) + 1);
    counted = Math.max(counted, to);
  }
  return { years: Math.min(Math.floor(months / 12), max), roles: ranges.length };
}
