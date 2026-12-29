import type { CvSkillInput } from "../cv/schemas";

type PersonaSkill = Pick<CvSkillInput, "years"> & {
  slug: string;
  level?: NonNullable<CvSkillInput["level"]>;
};

/** Raise it with every change below. Guests keep what they got until they reset. */
export const SEED_VERSION = 1;

/** How many jobs a new guest finds in Apply next. */
export const SAVED_JOBS = 5;

/** The persona's name, as every page writes it. */
export const DEMO_PERSONA = "Alex Rossi (demo)";

/**
 * The demo persona (ADR 0023): made up, and marked "(demo)" wherever the name shows. Skills and the role
 * go by their slugs, because ids can differ between databases.
 */
export const PERSONA = {
  fullName: DEMO_PERSONA,
  cvName: "Software Engineer · EN (demo)",
  language: "en",
  roleSlug: "software-engineer",
  skills: [
    { slug: "typescript", years: 5 },
    { slug: "react", years: 5 },
    { slug: "node-js", years: 4 },
    { slug: "python", years: 3 },
    { slug: "sql", years: 5 },
    { slug: "postgresql", years: 4 },
    { slug: "rest-api", years: 5 },
    { slug: "docker", years: 3 },
    { slug: "aws", years: 1 }, // shorter than most jobs ask for, so that the years hint has a case (issue #13)
    { slug: "cloud-computing", years: 3 },
    { slug: "ci-cd", years: 3 },
    { slug: "git", years: 6 },
    { slug: "back-end-development", years: 5 },
    { slug: "debugging", years: null },
    { slug: "problem-solving", years: null },
    { slug: "english", years: null, level: "C1" },
    { slug: "italian", years: null, level: "native" },
  ] satisfies PersonaSkill[],
  /** Saved in place of real jobs when too few of those suit the persona. */
  externalJobs: [
    { title: "Software Engineer", company: "Fiordo (demo)" },
    { title: "Full-stack Developer", company: "Lanterna Assicura (demo)" },
    { title: "Back-end Developer", company: "Orsa Logistica (demo)" },
    { title: "Platform Engineer", company: "Velaria (demo)" },
    { title: "Product Engineer", company: "Cantiere Nove (demo)" },
  ],
} as const;
