import { env } from "cloudflare:workers";
import { company, job, jobSkill } from "@jobdash/db/schema/jobs";
import { appSetting } from "@jobdash/db/schema/settings";
import { role, skill } from "@jobdash/db/schema/skills";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { expect, test } from "vitest";
import {
  extractAllSkills,
  makePosting,
  newSource,
  runSource,
  testCore,
  type TestCore,
} from "../testing/index";

const DAY = 24 * 60 * 60 * 1000;

/** What is stored about the skills of a company's jobs. No screen shows the weights yet (issue #11). */
async function skillsOf({ db }: TestCore, companyName: string) {
  const jobs = await db
    .select({
      id: job.id,
      role: role.slug,
      seniority: job.seniority,
      status: job.skillsStatus,
      count: job.skillCount,
      total: job.skillWeightTotal,
    })
    .from(job)
    .innerJoin(company, eq(company.id, job.companyId))
    .leftJoin(role, eq(role.id, job.roleId))
    .where(eq(company.name, companyName))
    .orderBy(job.id);
  return Promise.all(
    jobs.map(async ({ id, ...row }) => ({
      ...row,
      skills: Object.fromEntries(
        (
          await db
            .select({ slug: skill.slug, weight: jobSkill.weight })
            .from(jobSkill)
            .innerJoin(skill, eq(skill.id, jobSkill.skillId))
            .where(eq(jobSkill.jobId, id))
            .orderBy(desc(jobSkill.weight), asc(skill.slug))
        ).map(({ slug, weight }) => [slug, weight]),
      ),
    })),
  );
}

const slugsOf = async (world: TestCore, companyName: string) =>
  (await skillsOf(world, companyName)).map(({ skills }) => Object.keys(skills).sort());

/** Another version of the same taxonomy. */
async function raiseTaxonomyVersion({ db }: TestCore) {
  const [setting] = await db.select().from(appSetting);
  const value = JSON.parse(setting?.value ?? "{}") as { version: number };
  await db
    .update(appSetting)
    .set({ value: JSON.stringify({ ...value, version: value.version + 1 }) });
}

test("a job gets its skills with the weights of ADR 0020, its role and its level", async () => {
  const world = testCore(env);
  await runSource(world, newSource(), [
    makePosting({
      companyName: "Worked Example",
      title: "Senior Front-End Engineer",
      descriptionHtml:
        "<ul><li>TypeScript and React</li><li>PostgreSQL</li><li>We are Agile</li></ul>" +
        "<p>Fluent in English. Good at teamwork.</p>",
    }),
  ]);
  expect(await skillsOf(world, "Worked Example")).toMatchObject([
    { status: "pending", count: 0, skills: {} },
  ]);
  await extractAllSkills(world);
  expect(await skillsOf(world, "Worked Example")).toEqual([
    {
      role: "front-end-developer",
      seniority: "senior",
      status: "dictionary",
      count: 6,
      total: 4.75,
      skills: { agile: 1, postgresql: 1, react: 1, typescript: 1, english: 0.5, teamwork: 0.25 },
    },
  ]);
});

test("an Italian posting and an English one asking for the same get the same skills", async () => {
  const world = testCore(env);
  await runSource(world, newSource(), [
    makePosting({
      companyName: "Two Languages",
      descriptionHtml: "<p>Microservices, relational databases, teamwork. Fluent in English.</p>",
    }),
    makePosting({
      companyName: "Two Languages",
      descriptionHtml:
        "<p>Microservizi, database relazionali, lavoro di squadra. Conoscenza dell’inglese.</p>",
    }),
  ]);
  await extractAllSkills(world);
  const same = ["english", "microservices", "relational-databases", "teamwork"];
  expect(await slugsOf(world, "Two Languages")).toEqual([same, same]);
});

test("a job that names no skill or role is finished too", async () => {
  const world = testCore(env);
  await runSource(world, newSource(), [
    makePosting({ companyName: "Says Nothing", title: "Beekeeper", descriptionHtml: "" }),
  ]);
  await extractAllSkills(world);
  expect(await skillsOf(world, "Says Nothing")).toEqual([
    { role: null, seniority: "unknown", status: "dictionary", count: 0, total: 0, skills: {} },
  ]);
});

test("a company's own name isn't a skill of its jobs", async () => {
  const world = testCore(env);
  const posting = { title: "Beekeeper", descriptionHtml: "<p>Grafana is hiring. Kafka too.</p>" };
  await runSource(world, newSource(), [
    makePosting({ ...posting, companyName: "Grafana Inc." }),
    makePosting({ ...posting, companyName: "Not Them" }),
  ]);
  await extractAllSkills(world);
  expect(await slugsOf(world, "Grafana Inc.")).toEqual([["kafka"]]);
  expect(await slugsOf(world, "Not Them")).toEqual([["grafana", "kafka"]]);
});

test("a changed description is read again, an unchanged one isn't", async () => {
  const world = testCore(env);
  const source = newSource();
  const kept = makePosting({ companyName: "Kept Text", descriptionHtml: "<p>Python</p>" });
  const changed = makePosting({ companyName: "Changed Text", descriptionHtml: "<p>Python</p>" });
  await runSource(world, source, [kept, changed]);
  await extractAllSkills(world);

  world.clock.advance(DAY);
  // A new salary is a change, but not of the text.
  await runSource(world, source, [
    { ...kept, salaryMin: 40_000, salaryCurrency: "EUR", salaryPeriod: "year" },
    { ...changed, descriptionHtml: "<p>Rust</p>" },
  ]);
  expect(await skillsOf(world, "Kept Text")).toMatchObject([{ status: "dictionary" }]);
  // It keeps its old skills until the step has run.
  expect(await skillsOf(world, "Changed Text")).toMatchObject([
    { status: "pending", skills: { python: 1 } },
  ]);
  await extractAllSkills(world);
  expect(await skillsOf(world, "Changed Text")).toMatchObject([
    { status: "dictionary", skills: { rust: 1 } },
  ]);
});

test("a new taxonomy reads the open jobs again, and leaves the closed ones", async () => {
  const world = testCore(env);
  const source = newSource();
  const closing = makePosting({ companyName: "Closing", descriptionHtml: "<p>Python</p>" });
  const staying = makePosting({ companyName: "Staying", descriptionHtml: "<p>Python</p>" });
  await runSource(world, source, [closing, staying]);
  await extractAllSkills(world);
  await runSource(world, source, [staying], { closed: [closing.sourceId] });

  await raiseTaxonomyVersion(world);
  // Without their skills it shows which of the two are read again.
  const own = world.db
    .select({ id: job.id })
    .from(job)
    .innerJoin(company, eq(company.id, job.companyId))
    .where(inArray(company.name, ["Closing", "Staying"]));
  await world.db.delete(jobSkill).where(inArray(jobSkill.jobId, own));
  await extractAllSkills(world);
  expect(await slugsOf(world, "Staying")).toEqual([["python"]]);
  expect(await slugsOf(world, "Closing")).toEqual([[]]);
});

test("a job that closed before it was read is read once", async () => {
  const world = testCore(env);
  const source = newSource();
  const posting = makePosting({ companyName: "Too Quick", descriptionHtml: "<p>Python</p>" });
  await runSource(world, source, [posting]);
  await runSource(world, source, [], { closed: [posting.sourceId] });
  await extractAllSkills(world);
  expect(await skillsOf(world, "Too Quick")).toMatchObject([
    { status: "dictionary", skills: { python: 1 } },
  ]);
});

test("more jobs than one step reads all get their skills", async () => {
  const world = testCore(env);
  await runSource(
    world,
    newSource(),
    Array.from({ length: 130 }, (_, n) =>
      makePosting({
        companyName: "Many Skills",
        title: `Engineer ${n}`,
        descriptionHtml: "<p>Python, Java, SQL, Docker, Kubernetes, React, Angular, Git</p>",
      }),
    ),
  );
  await extractAllSkills(world);
  const jobs = await skillsOf(world, "Many Skills");
  expect(jobs).toHaveLength(130);
  expect(new Set(jobs.map(({ count, status }) => `${status} ${count}`))).toEqual(
    new Set(["dictionary 8"]),
  );
});
