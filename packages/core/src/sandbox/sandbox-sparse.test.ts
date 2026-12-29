import { env } from "cloudflare:workers";
import { parseTaxonomy } from "../skills/taxonomy";
import { SEED } from "@jobdash/db/seed";
import { expect, test } from "vitest";
import {
  extractAllSkills,
  makeActor,
  makePosting,
  newSource,
  runSource,
  testCore,
} from "../testing/index";
import { PERSONA } from "./persona";

test("every skill and the role of the persona are on the curated lists", () => {
  const { skills, roles } = parseTaxonomy(SEED);
  const known = new Set(skills.map(({ slug }) => slug));
  expect(PERSONA.skills.filter(({ slug }) => !known.has(slug))).toEqual([]);
  expect(roles.map(({ slug }) => slug)).toContain(PERSONA.roleSlug);
});

test("whatever has a made-up name says that it is a demo", () => {
  const names = [
    PERSONA.fullName,
    PERSONA.cvName,
    ...PERSONA.externalJobs.map((one) => one.company),
  ];
  for (const name of names) expect(name).toMatch(/\(demo\)$/);
});

test("sparse: where few jobs suit the persona, fictional ones fill the list", async () => {
  const world = testCore(env);
  const [first, second] = [await makeActor(world), await makeActor(world)];
  const listOf = async (actor: typeof first) => {
    const list = await world.core.as(actor).applications.applyNext();
    if (!list.ok) throw new Error(list.error.code);
    return list.value.waiting.map(({ job, external }) => job?.title ?? external?.company);
  };
  await world.core.visitor().seedSandbox(first.userId);
  expect(await listOf(first)).toEqual([
    "Fiordo (demo)",
    "Lanterna Assicura (demo)",
    "Orsa Logistica (demo)",
    "Velaria (demo)",
    "Cantiere Nove (demo)",
  ]);

  const posting = (title: string, text: string, values = {}) =>
    makePosting({ title, descriptionHtml: `<p>${text}</p>`, ...values });
  await runSource(world, newSource(), [
    posting("Half", "Docker, TypeScript, Rust and Kafka"),
    posting("All", "Docker, TypeScript and React"),
    posting("Nothing in common", "Rust, Kafka and Scala language"),
    posting("Too little is known", "Docker and TypeScript"),
    posting("Out of reach", "Docker, TypeScript and Python", { eligibleCountries: ["US"] }),
    posting("In an office", "Docker, TypeScript and SQL", { workMode: "onsite", country: "IT" }),
  ]);
  await extractAllSkills(world);
  await world.core.visitor().seedSandbox(second.userId);
  expect(await listOf(second)).toEqual([
    "All",
    "Half",
    "Fiordo (demo)",
    "Lanterna Assicura (demo)",
    "Orsa Logistica (demo)",
  ]);
});
