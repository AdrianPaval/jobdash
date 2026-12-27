import { env } from "cloudflare:workers";
import { role, roleAlias, skill, skillAlias } from "@jobdash/db/schema/skills";
import { SEED } from "@jobdash/db/seed";
import { eq, isNull } from "drizzle-orm";
import { expect, test } from "vitest";
import { testCore } from "../testing/index";
import { taxonomyVersion } from "./dictionary";
import { createDictionary, findMentions } from "./match";
import { parseTaxonomy } from "./taxonomy";
import { taxonomySql } from "./taxonomy-sql";

const seedOf = (skills: string, roles = "dev | Developer") => ({
  version: 3,
  onet: "31.1",
  skills: { tool: skills },
  roles,
});

test("a line of the seed becomes a skill with every name it has", () => {
  const { skills } = parseTaxonomy(
    seedOf("code-review | Code review | Revisione del codice | reviews? | revisione codice"),
  );
  expect(skills).toEqual([
    {
      slug: "code-review",
      labelEn: "Code review",
      labelIt: "Revisione del codice",
      category: "tool",
      aliases: [
        {
          alias: "Code review",
          matchKey: "codereview",
          lang: "en",
          origin: "curated",
          isAmbiguous: false,
        },
        {
          alias: "Revisione del codice",
          matchKey: "revisionedelcodice",
          lang: "it",
          origin: "curated",
          isAmbiguous: false,
        },
        { alias: "reviews", matchKey: "reviews", lang: "en", origin: "curated", isAmbiguous: true },
        {
          alias: "revisione codice",
          matchKey: "revisionecodice",
          lang: "it",
          origin: "curated",
          isAmbiguous: false,
        },
      ],
    },
  ]);
});

test("a label can be ambiguous itself, and a name in no language of its own counts for both", () => {
  const [go] = parseTaxonomy(seedOf("go | Go | | Go?, Golang")).skills;
  expect(go).toMatchObject({
    labelIt: null,
    aliases: [
      { alias: "Go", lang: null, isAmbiguous: true },
      { alias: "Golang", lang: null, isAmbiguous: false },
    ],
  });
});

test("two spellings of one name are kept as the one with the most breaks", () => {
  const [node] = parseTaxonomy(seedOf("node-js | NodeJS | | Node.js")).skills;
  expect(node?.aliases).toMatchObject([{ alias: "Node.js", matchKey: "nodejs" }]);
});

test("a name that says two skills is marked in both", () => {
  const line = "java | Java | | Java Spring&\nspring | Spring | | Java Spring&";
  const { skills } = parseTaxonomy(seedOf(line));
  expect(skills.map(({ aliases }) => aliases.map(({ alias }) => alias))).toEqual([
    ["Java", "Java Spring"],
    ["Spring", "Java Spring"],
  ]);
});

test("the lists find every skill of a pair", () => {
  const dictionary = createDictionary(
    parseTaxonomy(SEED).skills.flatMap(({ slug, aliases }) =>
      aliases.map((alias) => ({ ...alias, id: slug })),
    ),
  );
  const found = (text: string) =>
    findMentions(dictionary, text)
      .map(({ id }) => id)
      .sort();
  expect(found("Java Spring Boot developer")).toEqual(["java", "spring-boot"]);
  expect(found("Java Spring and Hibernate")).toEqual(["hibernate", "java", "spring"]);
  expect(found("Fluent in English and Italian")).toEqual(["english", "italian"]);
  expect(found("French and English")).toEqual(["english", "french"]);
  expect(found("inglese e tedesco")).toEqual(["english", "german"]);
});

test.each([
  ["a | Alpha\na | Beta", "a: listed twice"],
  ["a | Alpha\nb | Beta | | Alpha&", '"Alpha" names both a and b'],
  ["a | Alpha\nb | Beta | | alpha", '"alpha" names both a and b'],
  ["Not A Slug | Alpha", "slug"],
])("a seed with a mistake is refused: %s", (skills, problem) => {
  expect(() => parseTaxonomy(seedOf(skills))).toThrow(problem);
});

test("the seed holds no mistake and is as big as ADRs 0017 and 0018 want", () => {
  const { skills, roles } = parseTaxonomy(SEED);
  expect(skills.length).toBeGreaterThan(300);
  expect(skills.length).toBeLessThanOrEqual(1500);
  expect(roles.length).toBeGreaterThanOrEqual(40);
  expect(roles.length).toBeLessThanOrEqual(80);
});

/** What the tables hold, written as the seed parser gives it. */
async function stored({ db }: ReturnType<typeof testCore>) {
  const columns = (table: typeof skillAlias | typeof roleAlias) => ({
    alias: table.alias,
    matchKey: table.matchKey,
    lang: table.lang,
    origin: table.origin,
  });
  const [skills, skillAliases, roles, roleAliases] = await Promise.all([
    db.select().from(skill).where(isNull(skill.retiredAt)).orderBy(skill.slug),
    db
      .select({ ...columns(skillAlias), isAmbiguous: skillAlias.isAmbiguous, slug: skill.slug })
      .from(skillAlias)
      .innerJoin(skill, eq(skill.id, skillAlias.skillId)),
    db.select().from(role).where(isNull(role.retiredAt)).orderBy(role.slug),
    db
      .select({ ...columns(roleAlias), slug: role.slug })
      .from(roleAlias)
      .innerJoin(role, eq(role.id, roleAlias.roleId)),
  ]);
  const byKey = (a: { matchKey: string }, b: { matchKey: string }) =>
    a.matchKey < b.matchKey ? -1 : 1;
  const of = <T extends { slug: string; matchKey: string }>(all: T[], wanted: string) =>
    all.flatMap(({ slug, ...alias }) => (slug === wanted ? [alias] : [])).sort(byKey);
  return {
    skills: skills.map(({ slug, labelEn, labelIt, category }) => ({
      slug,
      labelEn,
      labelIt,
      category,
      aliases: of(skillAliases, slug),
    })),
    roles: roles.map(({ slug, labelEn, labelIt }) => ({
      slug,
      labelEn,
      labelIt,
      aliases: of(roleAliases, slug),
    })),
  };
}
const sorted = ({ skills, roles }: ReturnType<typeof parseTaxonomy>) => {
  const inOrder = <T extends { slug: string; aliases: { matchKey: string }[] }>(entries: T[]) =>
    entries
      .map((entry) => ({
        ...entry,
        aliases: [...entry.aliases].sort((a, b) => (a.matchKey < b.matchKey ? -1 : 1)),
      }))
      .sort((a, b) => (a.slug < b.slug ? -1 : 1));
  return { skills: inOrder(skills), roles: inOrder(roles) };
};

// If this fails, the lists were edited and `pnpm taxonomy:migrate` wasn't run.
test("the migrations leave a database with exactly the seed lists", async () => {
  const world = testCore(env);
  const taxonomy = parseTaxonomy(SEED);
  expect(await taxonomyVersion(world.db)).toBe(SEED.version);
  const roleOrigins = sorted(taxonomy).roles.map((entry) => ({
    ...entry,
    aliases: entry.aliases.map(({ alias, matchKey, lang, origin }) => ({
      alias,
      matchKey,
      lang,
      origin,
    })),
  }));
  expect(await stored(world)).toEqual({ skills: sorted(taxonomy).skills, roles: roleOrigins });
});

test("a new version retires what is gone, keeps ids and leaves the owner's names", async () => {
  const world = testCore(env);
  const { db } = world;
  const apply = async (seed: Parameters<typeof parseTaxonomy>[0]) => {
    const sql = taxonomySql(parseTaxonomy(seed), { onet: "31.1", now: world.clock.now() });
    for (const statement of sql.split("--> statement-breakpoint"))
      await env.DB.prepare(statement).run();
  };
  const [before] = await db.select().from(skill).where(eq(skill.slug, "react"));
  if (!before) throw new Error("The seed has no React");
  await db.insert(skillAlias).values({
    skillId: before.id,
    alias: "Reagire",
    matchKey: "reagire",
    lang: "it",
    origin: "owner",
    isAmbiguous: false,
  });
  await apply({ ...seedOf("react | React library | Libreria React"), version: 2 });

  const { skills } = await stored(world);
  expect(skills).toMatchObject([{ slug: "react", labelEn: "React library" }]);
  expect(skills[0]?.aliases.map(({ alias }) => alias)).toEqual([
    "Libreria React",
    "React library",
    "Reagire",
  ]);
  expect(await db.select().from(skill).where(eq(skill.slug, "react"))).toMatchObject([
    { id: before.id, addedInTaxonomyVersion: 1 },
  ]);
  expect(await taxonomyVersion(db)).toBe(2);
  await apply(SEED);
  expect((await stored(world)).skills.length).toBe(parseTaxonomy(SEED).skills.length);
});
