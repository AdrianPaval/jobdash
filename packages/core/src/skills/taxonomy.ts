import type { SkillCategory } from "../scoring/config";
import { countWords, matchKey } from "./match";

type Seed = {
  version: number;
  onet: string;
  skills: Partial<Record<SkillCategory, string>>;
  roles: string;
};
type TaxonomyAlias = {
  alias: string;
  matchKey: string;
  /** Null when it is the same in both languages. */
  lang: "en" | "it" | null;
  origin: "curated";
  isAmbiguous: boolean;
};
type TaxonomyEntry = {
  slug: string;
  labelEn: string;
  /** Null when it is the English one. */
  labelIt: string | null;
  aliases: TaxonomyAlias[];
};
export type TaxonomySkill = TaxonomyEntry & { category: SkillCategory };
export type Taxonomy = { version: number; skills: TaxonomySkill[]; roles: TaxonomyEntry[] };

type Parsed = { entry: TaxonomyEntry; sharedKeys: Set<string> };

const namesIn = (cell = "") =>
  cell
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);

/** A name with a `&` says this skill and another one, which has it too. */
function parseLine(line: string): Parsed {
  const [slug = "", labelEn = "", labelIt = "", names, italianNames] = line
    .split("|")
    .map((cell) => cell.trim());
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || !labelEn)
    throw new Error(`Not a slug and a label: ${line}`);
  const english = labelIt ? "en" : null;
  const byKey = new Map<string, TaxonomyAlias>();
  const sharedKeys = new Set<string>();
  const add = (written: string, lang: TaxonomyAlias["lang"]) => {
    const isAmbiguous = written.endsWith("?");
    const alias = written.replace(/[?&]$/, "");
    const key = matchKey(alias);
    if (written.endsWith("&")) sharedKeys.add(key);
    if (!key) throw new Error(`${slug}: "${alias}" has no letters`);
    const same = byKey.get(key);
    byKey.set(key, {
      alias: same && countWords(same.alias) >= countWords(alias) ? same.alias : alias,
      matchKey: key,
      lang: same && same.lang !== lang ? null : lang,
      origin: "curated",
      isAmbiguous: isAmbiguous || (same?.isAmbiguous ?? false),
    });
  };
  add(labelEn, english);
  if (labelIt) add(labelIt, "it");
  for (const name of namesIn(names)) add(name, english);
  for (const name of namesIn(italianNames)) add(name, "it");
  return {
    entry: { slug, labelEn, labelIt: labelIt || null, aliases: [...byKey.values()] },
    sharedKeys,
  };
}

function parseLines(text: string) {
  return text
    .split("\n")
    .filter((line) => line.trim())
    .map(parseLine);
}

/** Refuses what the reader of a list can't see: a slug used twice, or a name of two entries. */
function check(parsed: Parsed[]) {
  const problems: string[] = [];
  const slugs = new Set<string>();
  const owners = new Map<string, { slug: string; isShared: boolean }>();
  for (const { entry, sharedKeys } of parsed) {
    const { slug, aliases } = entry;
    if (slugs.has(slug)) problems.push(`${slug}: listed twice`);
    slugs.add(slug);
    for (const { alias, matchKey: key, isAmbiguous } of aliases) {
      if (isAmbiguous) continue;
      const isShared = sharedKeys.has(key);
      const owner = owners.get(key);
      if (owner && !(isShared && owner.isShared))
        problems.push(`"${alias}" names both ${owner.slug} and ${slug}`);
      owners.set(key, { slug, isShared });
    }
  }
  if (problems.length > 0) throw new Error(problems.join("\n"));
}

/** Reads the seed lists of `@jobdash/db/seed`. The first of them says how a line is written. */
export function parseTaxonomy({ version, skills, roles }: Seed): Taxonomy {
  const parsedSkills = Object.entries(skills).map(([category, text]) => ({
    category: category as SkillCategory,
    lines: parseLines(text),
  }));
  const parsedRoles = parseLines(roles);
  check(parsedSkills.flatMap(({ lines }) => lines));
  check(parsedRoles);
  return {
    version,
    skills: parsedSkills.flatMap(({ category, lines }) =>
      lines.map(({ entry }) => ({ ...entry, category })),
    ),
    roles: parsedRoles.map(({ entry }) => entry),
  };
}
