import { FIT_SKILLS } from "./config";

export { FIT_SKILLS };

export type Fit = {
  /** The share of the demand that is on the CV, as a whole number. */
  percent: number;
  /** How many of the skills that count are on the CV, and how many count. */
  covered: number;
  of: number;
};

/**
 * Market fit (ADR 0020): the demand of the skills on the CV ÷ the demand of all, over the skills with the most
 * demand. They have to come in order of demand. The years never count.
 */
export function fitOf(skills: { demand: number; isOnCv: boolean }[]): Fit {
  const counted = skills.slice(0, FIT_SKILLS);
  const covered = counted.filter(({ isOnCv }) => isOnCv);
  const total = demandOf(counted);
  return {
    percent: total > 0 ? Math.round((100 * demandOf(covered)) / total) : 0,
    covered: covered.length,
    of: counted.length,
  };
}

const demandOf = (skills: { demand: number }[]) =>
  skills.reduce((sum, { demand }) => sum + demand, 0);
