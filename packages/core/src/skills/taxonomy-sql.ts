import type { Taxonomy } from "./taxonomy";

/** A statement of D1 can be 100 KB long. */
const ROWS_PER_STATEMENT = 200;

const text = (value: string | null) =>
  value === null ? "NULL" : `'${value.replaceAll("'", "''")}'`;

const chunked = <T>(rows: T[], statement: (values: string) => string, row: (one: T) => string) =>
  Array.from({ length: Math.ceil(rows.length / ROWS_PER_STATEMENT) }, (_, at) =>
    statement(
      rows
        .slice(at * ROWS_PER_STATEMENT, (at + 1) * ROWS_PER_STATEMENT)
        .map(row)
        .join(",\n"),
    ),
  );

const VERSION_LINE = /^-- Taxonomy version (\d+)\b/m;
/** The version that a migration brings, if it is one of these. */
export const versionIn = (sql: string) => {
  const version = VERSION_LINE.exec(sql)?.[1];
  return version ? Number(version) : null;
};

/**
 * SQL that makes the four taxonomy tables hold exactly this taxonomy, whatever version they had. Skills
 * and roles keep their ids, because jobs point at them: one that is gone is retired. The names that the
 * owner added stay.
 */
export function taxonomySql(
  { version, skills, roles }: Taxonomy,
  { onet, now }: { onet: string; now: number },
) {
  const aliasesOf = (entries: { slug: string; aliases: Taxonomy["skills"][number]["aliases"] }[]) =>
    entries.flatMap(({ slug, aliases }) => aliases.map((alias) => ({ slug, ...alias })));
  const retire = (table: string, slugs: string[]) =>
    `UPDATE \`${table}\` SET \`retired_at\` = ${now} WHERE \`retired_at\` IS NULL AND \`slug\` NOT IN (SELECT \`value\` FROM json_each(${text(JSON.stringify(slugs))}));`;
  const statements = [
    ...chunked(
      skills,
      (values) =>
        `INSERT INTO \`skill\` (\`slug\`, \`label_en\`, \`label_it\`, \`category\`, \`added_in_taxonomy_version\`, \`created_at\`) VALUES\n${values}\nON CONFLICT (\`slug\`) DO UPDATE SET \`label_en\` = excluded.\`label_en\`, \`label_it\` = excluded.\`label_it\`, \`category\` = excluded.\`category\`, \`retired_at\` = NULL;`,
      ({ slug, labelEn, labelIt, category }) =>
        `(${[text(slug), text(labelEn), text(labelIt), text(category), version, now].join(", ")})`,
    ),
    retire(
      "skill",
      skills.map(({ slug }) => slug),
    ),
    "DELETE FROM `skill_alias` WHERE `origin` <> 'owner';",
    ...chunked(
      aliasesOf(skills),
      (values) =>
        `INSERT INTO \`skill_alias\` (\`skill_id\`, \`alias\`, \`match_key\`, \`lang\`, \`origin\`, \`is_ambiguous\`) SELECT \`skill\`.\`id\`, \`column2\`, \`column3\`, \`column4\`, \`column5\`, \`column6\` FROM (VALUES\n${values}\n) INNER JOIN \`skill\` ON \`skill\`.\`slug\` = \`column1\` WHERE true ON CONFLICT DO NOTHING;`,
      ({ slug, alias, matchKey, lang, origin, isAmbiguous }) =>
        `(${[text(slug), text(alias), text(matchKey), text(lang), text(origin), Number(isAmbiguous)].join(", ")})`,
    ),
    ...chunked(
      roles,
      (values) =>
        `INSERT INTO \`role\` (\`slug\`, \`label_en\`, \`label_it\`, \`created_at\`) VALUES\n${values}\nON CONFLICT (\`slug\`) DO UPDATE SET \`label_en\` = excluded.\`label_en\`, \`label_it\` = excluded.\`label_it\`, \`retired_at\` = NULL;`,
      ({ slug, labelEn, labelIt }) =>
        `(${[text(slug), text(labelEn), text(labelIt), now].join(", ")})`,
    ),
    retire(
      "role",
      roles.map(({ slug }) => slug),
    ),
    "DELETE FROM `role_alias` WHERE `origin` <> 'owner';",
    ...chunked(
      aliasesOf(roles),
      (values) =>
        `INSERT INTO \`role_alias\` (\`role_id\`, \`alias\`, \`match_key\`, \`lang\`, \`origin\`) SELECT \`role\`.\`id\`, \`column2\`, \`column3\`, \`column4\`, \`column5\` FROM (VALUES\n${values}\n) INNER JOIN \`role\` ON \`role\`.\`slug\` = \`column1\` WHERE true ON CONFLICT DO NOTHING;`,
      ({ slug, alias, matchKey, lang, origin }) =>
        `(${[text(slug), text(alias), text(matchKey), text(lang), text(origin)].join(", ")})`,
    ),
    `INSERT INTO \`app_setting\` (\`key\`, \`value\`, \`updated_at\`) VALUES ('taxonomy', ${text(JSON.stringify({ version, onet }))}, ${now}) ON CONFLICT (\`key\`) DO UPDATE SET \`value\` = excluded.\`value\`, \`updated_at\` = excluded.\`updated_at\`;`,
  ];
  return `-- Taxonomy version ${version}. Written by \`pnpm taxonomy:migrate\` from packages/db/seed: edit those lists, not this.\n${statements.join("\n--> statement-breakpoint\n")}\n`;
}
