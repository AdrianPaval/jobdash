import type { CvSkill } from "@jobdash/core";

/** What the Compact template puts together, in its order. A language here is one to program in. */
const GROUPS = {
  languages: ["programming_language"],
  frameworks: ["framework_library"],
  tools: ["tool"],
  practices: ["practice"],
  cloud: ["cloud_platform", "database"],
  other: ["domain_knowledge", "soft_skill"],
} as const satisfies Record<string, CvSkill["category"][]>;
type Group = keyof typeof GROUPS;
const GROUP_NAMES = Object.keys(GROUPS) as Group[];

export type SkillWords = Record<
  "native" | "tech" | "underYear" | "oneYear" | "manyYears",
  string
> & { groups: Record<Group, string> };

/** The place of each skill in the order of demand, by its ID. */
export type Order = ReadonlyMap<number, { rank: number }>;

type Options = {
  /** The CV's own. */
  language: "en" | "it";
  words: SkillWords;
  /** The demand in the target role's jobs, when there are enough. */
  asked: Order | null;
  hasYears: boolean;
};

/** The skills and the spoken languages as a CV prints them: by demand, then years, then name (ADR 0026). */
export function printSkills(all: CvSkill[], { language, words, asked, hasYears }: Options) {
  const label = (skill: CvSkill) => skill.label[language];
  const rankOf = ({ skillId }: CvSkill) => asked?.get(skillId)?.rank ?? Number.MAX_SAFE_INTEGER;
  const sorted = all.toSorted(
    (a, b) =>
      rankOf(a) - rankOf(b) ||
      (b.years ?? -1) - (a.years ?? -1) ||
      label(a).localeCompare(label(b), language),
  );
  const print = (skill: CvSkill) =>
    hasYears && skill.years !== null
      ? `${label(skill)} · ${printYears(skill.years, words)}`
      : label(skill);
  const skills = sorted.filter(({ isLanguage }) => !isLanguage);
  return {
    // The dot can't stand between two skills when it stands inside one.
    skills: skills.map(print).join(hasYears ? ", " : " · "),
    groups: GROUP_NAMES.map((group) => ({
      title: words.groups[group],
      skills: skills
        .filter(({ category }) => (GROUPS[group] as readonly string[]).includes(category))
        .map(print)
        .join(", "),
    })).filter((group) => group.skills !== ""),
    languages: sorted
      .filter(({ isLanguage }) => isLanguage)
      .map((one) => {
        const level = one.level === "native" ? words.native : one.level;
        return level ? `${label(one)} (${level})` : label(one);
      })
      .join(" · "),
  };
}

function printYears(years: number, { underYear, oneYear, manyYears }: SkillWords) {
  if (years === 0) return underYear;
  return years === 1 ? oneYear : manyYears.replace("{years}", String(years));
}

/** The skills of a job or a project, in the order they were tagged. Empty without any. */
export const printTags = (tags: number[], skills: CvSkill[], language: "en" | "it") =>
  tags
    .flatMap((id) => skills.find(({ skillId }) => skillId === id)?.label[language] ?? [])
    .join(", ");
