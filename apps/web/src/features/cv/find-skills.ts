import type { SkillOption } from "@jobdash/core";

/** "Node.js", "NodeJS" and "node js" are the same here, and so are "accessibilità" and "accessibilita". */
const fold = (text: string) =>
  text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+#]/gu, "");
const wordsOf = (text: string) => text.split(/[^\p{L}\p{M}\p{N}+#]+/u).map(fold);

const MAX_FOUND = 20;
/** Shorter ones are in the middle of too many names. */
const MIN_INSIDE = 3;

/** How well a name fits what was typed: the lower the better, null for not at all. */
function rank(name: string, typed: string) {
  const folded = fold(name);
  if (folded === typed) return 0;
  if (folded.startsWith(typed)) return 1;
  if (wordsOf(name).some((word) => word.startsWith(typed))) return 2;
  return typed.length >= MIN_INSIDE && folded.includes(typed) ? 3 : null;
}

/** The skills that a few typed letters may mean, by any of their names in either language. */
export function findSkills(options: SkillOption[], query: string): SkillOption[] {
  const typed = fold(query);
  if (!typed) return [];
  return options
    .flatMap((option) => {
      const { label, aliases } = option;
      const ranks = [
        ...[label.en, label.it].map((name) => rank(name, typed)),
        // A label beats another name that fits as well.
        ...aliases.map((name) => rank(name, typed)).map((one) => (one === null ? null : one + 0.5)),
      ].filter((one) => one !== null);
      return ranks.length > 0 ? [{ option, best: Math.min(...ranks) }] : [];
    })
    .sort((a, b) => a.best - b.best) // stable, so the options stay in their own order
    .slice(0, MAX_FOUND)
    .map(({ option }) => option);
}
