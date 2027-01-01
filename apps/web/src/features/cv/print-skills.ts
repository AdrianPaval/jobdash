import type { CvSkill } from "@jobdash/core";

/** The skills and the spoken languages as a CV prints them, in its own language. */
export function printSkills(skills: CvSkill[], language: "en" | "it", native: string) {
  const label = (skill: CvSkill) => skill.label[language];
  const byLabel = skills.toSorted((a, b) => label(a).localeCompare(label(b), language));
  return {
    // Without the demand of a role's market (issue #20): by years, then by name.
    skills: byLabel
      .filter(({ isLanguage }) => !isLanguage)
      .sort((a, b) => (b.years ?? -1) - (a.years ?? -1))
      .map(label),
    languages: byLabel
      .filter(({ isLanguage }) => isLanguage)
      .map((one) => {
        const level = one.level === "native" ? native : one.level;
        return level ? `${label(one)} (${level})` : label(one);
      }),
  };
}
