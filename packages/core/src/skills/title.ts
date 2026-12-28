import type { SENIORITIES } from "@jobdash/db/schema/jobs";
import { findNames, type Dictionary } from "./match";

export type Seniority = (typeof SENIORITIES)[number];

/** The role a title names: the longest name of one, first in what stands before a comma or a dash. */
export function roleIn<Id>(roles: Dictionary<Id>, title: string): Id | null {
  const role = title.split(/[,(|–—:]| - /)[0] ?? title;
  for (const part of [role, title]) {
    const [longest] = findNames(roles, part).sort((a, b) => b.mention.length - a.mention.length);
    if (longest) return longest.id;
  }
  return null;
}

/** From the lowest. English and Italian. */
const LEVELS: [Seniority, RegExp][] = [
  [
    "intern",
    /\b(intern|internship|trainee|working student|tirocini\w*|stagist\w+|apprendist\w+|(?<!(early|late|growth)[ -])stage(?! manager))\b/g,
  ],
  ["junior", /\b(junior|jr|graduate|new grad|entry[ -]level|neolaureat\w+)\b/g],
  ["mid", /\b(mid(?![- ]market)|middle(?! (east|office))|intermediate)\b/g],
  ["senior", /\b(senior|sr)\b/g],
  ["lead", /\b(lead(?! gen)|leader|staff|principal|head|(?<!to the )director|responsabile)\b/g],
];
/** Between two levels that a job is open to: "Junior/Mid", "Mid-Senior", "junior o senior". */
const OR = /^\.?\s*(\/|-|–|,|or|to|o|e|and|&)\s*$/;

/** The level a title names. Of a choice, the lowest: the job is open from there. */
export function seniorityIn(title: string): Seniority {
  const text = title.toLowerCase();
  const levels = LEVELS.flatMap(([level, pattern], rank) =>
    [...text.matchAll(pattern)].map(({ 0: word, index }) => ({
      level,
      rank,
      start: index,
      end: index + word.length,
    })),
  ).sort((a, b) => a.start - b.start);
  const isChoice = levels.some(({ start }, at) => {
    const before = levels[at - 1];
    return before && OR.test(text.slice(before.end, start));
  });
  levels.sort((a, b) => a.rank - b.rank);
  const [lowest, highest] = [levels[0], levels.at(-1)];
  return (isChoice ? lowest : highest)?.level ?? "unknown";
}
