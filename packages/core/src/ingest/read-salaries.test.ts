import { env } from "cloudflare:workers";
import { company, job, posting } from "@jobdash/db/schema/jobs";
import { and, asc, eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { listAllJobs, makePosting, newSource, runSource, testCore } from "../testing/index";
import type { TestCore } from "../testing/index";

const jobsOf = async (world: TestCore, companyName: string) =>
  (await listAllJobs(world)).filter((one) => one.company === companyName);
const postingsOf = ({ db }: TestCore, sourceKey: string) =>
  db.select().from(posting).where(eq(posting.sourceKey, sourceKey)).orderBy(asc(posting.id));

async function readAllSalaries({ core }: TestCore) {
  let after: number | null = null;
  do {
    ({ next: after } = (await core.system().ingest.readSalaries({ after })) as {
      next: number | null;
    });
  } while (after !== null);
}

test("a salary found in the text shows on the job in Search", async () => {
  const world = testCore(env);
  await runSource(world, newSource(), [
    makePosting({
      companyName: "Salary In Text",
      descriptionHtml: "<h3>Offriamo</h3><p>RAL 35.000–45.000 €</p>",
    }),
  ]);
  expect(await jobsOf(world, "Salary In Text")).toMatchObject([
    {
      salary: {
        stated: { min: 35_000, max: 45_000, currency: "EUR", period: "year" },
        annualEuro: { min: 35_000, max: 45_000 },
        isFromText: true,
      },
    },
  ]);
});

test("a field comes before the text, and words without a currency are kept as they are", async () => {
  const world = testCore(env);
  const companyName = "Salary In Field";
  await runSource(world, newSource(), [
    makePosting({
      companyName,
      title: "One",
      descriptionHtml: "<p>RAL 35.000 €</p>",
      salaryMin: 3_000,
      salaryCurrency: "EUR",
      salaryPeriod: "month",
    }),
    makePosting({ companyName, title: "Two", salaryText: "60000–80000" }),
    makePosting({ companyName, title: "Three" }),
    makePosting({
      ...{ companyName, title: "Four", salaryMin: 50_000 },
      ...{ salaryCurrency: "US$", salaryPeriod: "year" },
    }),
  ]);
  const jobs = await jobsOf(world, companyName);
  const salaryOf = (title: string) => jobs.find((one) => one.title === title)?.salary;
  expect(salaryOf("One")).toEqual({
    stated: { min: 3_000, max: null, currency: "EUR", period: "month" },
    annualEuro: { min: 36_000, max: null },
    words: null,
    isFromText: false,
  });
  expect(salaryOf("Two")).toMatchObject({ stated: null, annualEuro: null, words: "60000–80000" });
  expect(salaryOf("Three")).toBeNull();
  expect(salaryOf("Four"), "not a currency code").toBeNull();
});

test("a job whose text says 14 months' pay counts them", async () => {
  const world = testCore(env);
  await runSource(world, newSource(), [
    makePosting({
      companyName: "Fourteen",
      descriptionHtml: "<p>Stipendio lordo mensile 2.000 € per 14 mensilità</p>",
    }),
  ]);
  expect(await jobsOf(world, "Fourteen")).toMatchObject([
    { salary: { annualEuro: { min: 28_000, max: null } } },
  ]);
});

test("saving the same posting again changes nothing", async () => {
  const world = testCore(env);
  const source = newSource();
  const item = makePosting({ descriptionHtml: "<p>RAL 35.000 €</p>" });
  await runSource(world, source, [item]);
  expect((await runSource(world, source, [item])).saved).toEqual({ new: 0, updated: 0 });
});

test("stored postings are read again after a change of the parser, and then left alone", async () => {
  const world = testCore(env);
  const [source, other, companyName] = [newSource(), newSource(), "Read Again"];
  const first = makePosting({ companyName, descriptionHtml: "<p>We build boats.</p>" });
  const second = makePosting({ companyName, descriptionHtml: "<p>RAL 35.000 €</p>" });
  await runSource(world, source, [first]);
  await runSource(world, other, [second]);
  // As they were before there was a parser.
  const { db } = world;
  await db
    .update(posting)
    .set({
      ...{ salaryMin: null, salaryCurrency: null, salaryPeriod: null, salaryOrigin: null },
      ...{ salaryAnnualEurMin: null, salaryParserVersion: null, salaryConfigVersion: null },
    })
    .where(eq(posting.sourceKey, other));
  await readAllSalaries(world);
  expect(await postingsOf(world, other)).toMatchObject([
    { salaryMin: 35_000, salaryAnnualEurMin: 35_000, salaryOrigin: "text" },
  ]);
  // A posting with a salary wins (ADR 0016), so the job is now shown from the second one.
  const [shown] = await db
    .select({ source: posting.sourceKey })
    .from(job)
    .innerJoin(company, eq(company.id, job.companyId))
    .innerJoin(posting, and(eq(posting.id, job.representativePostingId)))
    .where(eq(company.name, companyName));
  expect(shown).toEqual({ source: other });
  expect(await world.core.system().ingest.readSalaries({ after: null })).toEqual({
    read: 0,
    next: null,
  });
  // The next run finds them as they are.
  expect((await runSource(world, other, [second])).saved).toEqual({ new: 0, updated: 0 });
});

test("an older parser's finding goes when the text no longer gives it, and a field stays", async () => {
  const world = testCore(env);
  const source = newSource();
  await runSource(world, source, [
    makePosting(),
    makePosting({ salaryMin: 50_000, salaryCurrency: "EUR", salaryPeriod: "year" }),
  ]);
  const [wrong, field] = await postingsOf(world, source);
  const old = { salaryParserVersion: 0 };
  await world.db
    .update(posting)
    .set({ ...old, salaryMin: 9_999, salaryOrigin: "text" })
    .where(eq(posting.id, wrong?.id ?? 0));
  await world.db
    .update(posting)
    .set(old)
    .where(eq(posting.id, field?.id ?? 0));
  await readAllSalaries(world);
  expect(await postingsOf(world, source)).toMatchObject([
    { salaryMin: null, salaryOrigin: null },
    { salaryMin: 50_000, salaryAnnualEurMin: 50_000, salaryOrigin: "field" },
  ]);
});
