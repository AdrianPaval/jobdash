import type { Category } from "@jobdash/core";
import { kindOfTitle } from "./title-category";

/** Names of teams and departments that hold one kind of job. "Tech" or "Product" hold several. */
const TEAMS: [Category, RegExp][] = [
  ["security", /^((information|cyber|application) ?)?security( engineering)?$/],
  ["qa", /^(qa|quality (assurance|engineering))$/],
  ["devops", /^(devops|sre|site reliability|infrastructure|platform|cloud)( engineering)?$/],
  ["data", /^(data|analytics|machine learning)( (science|engineering|analytics|platform))?$/],
  ["design", /^((product|ux|ui ux) )?design$/],
  ["product", /^product management$/],
  ["it_support", /^(it support|help ?desk)$/],
  ["software", /^((software|product|back ?end|front ?end|full ?stack|mobile|web) )?engineering$/],
];

/**
 * The kind of job, by its title. Companies file all sorts of work under "Engineering", so the team and
 * the department only decide when the title says nothing (ADR 0019).
 */
export function categoryOfOpening(
  title: string,
  teams: (string | null | undefined)[],
): Category | null {
  const kind = kindOfTitle(title);
  if (kind) return kind === "other" ? null : kind;
  for (const team of teams) {
    const words = (team ?? "")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
    const found = TEAMS.find(([, pattern]) => pattern.test(words));
    if (found) return found[0];
  }
  return null;
}
