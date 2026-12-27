import type { SKILL_CATEGORIES } from "@jobdash/db/schema/skills";
import { countWords, matchKey } from "./match";

type Category = (typeof SKILL_CATEGORIES)[number];
type Seed = {
  version: number;
  onet: string;
  skills: Partial<Record<Category, string>>;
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
export type TaxonomySkill = TaxonomyEntry & { category: Category };
export type Taxonomy = { version: number; skills: TaxonomySkill[]; roles: TaxonomyEntry[] };

const namesIn = (cell = "") =>
  cell
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);

function parseLine(line: string): TaxonomyEntry {
  const [slug = "", labelEn = "", labelIt = "", names, italianNames] = line
    .split("|")
    .map((cell) => cell.trim());
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || !labelEn)
    throw new Error(`Not a slug and a label: ${line}`);
  const english = labelIt ? "en" : null;
  const byKey = new Map<string, TaxonomyAlias>();
  const add = (written: string, lang: TaxonomyAlias["lang"]) => {
    const isAmbiguous = written.endsWith("?");
    const alias = written.replace(/\?$/, "");
    const key = matchKey(alias);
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
  return { slug, labelEn, labelIt: labelIt || null, aliases: [...byKey.values()] };
}

function parseLines(text: string) {
  return text
    .split("\n")
    .filter((line) => line.trim())
    .map(parseLine);
}

/** Refuses what the reader of a list can't see: a slug used twice, or a name of two entries. */
function check(entries: TaxonomyEntry[]) {
  const problems: string[] = [];
  const slugs = new Set<string>();
  const owners = new Map<string, string>();
  for (const { slug, aliases } of entries) {
    if (slugs.has(slug)) problems.push(`${slug}: listed twice`);
    slugs.add(slug);
    for (const { alias, matchKey: key, isAmbiguous } of aliases) {
      if (isAmbiguous) continue;
      const owner = owners.get(key);
      if (owner && owner !== slug) problems.push(`"${alias}" names both ${owner} and ${slug}`);
      owners.set(key, slug);
    }
  }
  if (problems.length > 0) throw new Error(problems.join("\n"));
}

/** Reads the seed lists of `@jobdash/db/seed`, whose first file says how a line is written. */
export function parseTaxonomy({ version, skills, roles }: Seed): Taxonomy {
  const taxonomy = {
    version,
    skills: Object.entries(skills).flatMap(([category, text]) =>
      parseLines(text).map((entry) => ({ ...entry, category: category as Category })),
    ),
    roles: parseLines(roles),
  };
  check(taxonomy.skills);
  check(taxonomy.roles);
  return taxonomy;
}
