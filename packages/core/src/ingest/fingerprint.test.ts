import { env } from "cloudflare:workers";
import { job } from "@jobdash/db/schema/jobs";
import { like } from "drizzle-orm";
import { expect, test } from "vitest";
import { makePosting, newSource, runSource, testCore } from "../testing/index";
import { fingerprintOf } from "./fingerprint";

type Opening = Parameters<typeof fingerprintOf>[0];
const opening = (values: Partial<Opening> = {}): Opening => ({
  companyName: "Fiordo S.r.l.",
  title: "Senior Front-End Engineer",
  workMode: "remote",
  eligibleCountries: ["IT", "FR"],
  locationText: "Italy, France",
  city: null,
  country: null,
  ...values,
});
const office = {
  workMode: "hybrid",
  eligibleCountries: null,
  city: "Milano",
  country: "IT",
} as const;

test.each<[string, Partial<Opening>, Partial<Opening>]>([
  [
    "case, accents, punctuation and legal form",
    {},
    { companyName: "FIÒRDO", title: "senior front end engineer" },
  ],
  ["the order of the countries", {}, { eligibleCountries: ["FR", "IT"] }],
  ["worldwide", { eligibleCountries: [] }, { eligibleCountries: [] }],
  [
    "a city, though the sources disagree on hybrid",
    office,
    { ...office, workMode: "onsite", city: "MILANO" },
  ],
  [
    "remote in a country that a board names apart from its city",
    { eligibleCountries: ["IT"], locationText: "Milan", city: "Milan", country: "IT" },
    { eligibleCountries: ["IT"], locationText: "Italy" },
  ],
])("the same: %s", (_name, one, other) => {
  expect(fingerprintOf(opening(one))).not.toBeNull();
  expect(fingerprintOf(opening(one))).toBe(fingerprintOf(opening(other)));
});

test.each<[string, Partial<Opening>, Partial<Opening>]>([
  ["another title", {}, { title: "Front-End Engineer" }],
  ["a level in the title", { title: "Engineer II" }, { title: "Engineer III" }],
  ["C, C# and C++", { title: "C Developer" }, { title: "C# Developer" }],
  ["C# and C++", { title: "C# Developer" }, { title: "C++ Developer" }],
  ["another company", {}, { companyName: "Fiordo Labs" }],
  ["one more country", {}, { eligibleCountries: ["IT", "FR", "ES"] }],
  ["worldwide and one country", { eligibleCountries: [] }, { eligibleCountries: ["IT"] }],
  ["another city", office, { ...office, city: "Torino" }],
  ["the same city name in another country", office, { ...office, country: "US" }],
  ["remote and in an office", { eligibleCountries: ["IT"] }, office],
])("not the same: %s", (_name, one, other) => {
  expect(fingerprintOf(opening(one))).not.toBe(fingerprintOf(opening(other)));
});

test.each<[string, Partial<Opening>]>([
  ["remote, but not from where", { eligibleCountries: null }],
  ["a country without a city", { ...office, city: null }],
  ["a city without a country", { ...office, country: null }],
  // Another source may say "Boston, USA", and both would be remote in the USA.
  ["only half of it", { eligibleCountries: ["US"], locationText: "Austin, USA" }],
  ["nothing at all", { workMode: "unknown", eligibleCountries: null }],
])("no fingerprint when the place isn't known: %s", (_name, values) => {
  expect(fingerprintOf(opening(values))).toBeNull();
});

test("the migration gives the jobs we had already the same fingerprints", async () => {
  const world = testCore(env);
  await runSource(
    world,
    newSource(),
    [["IT"], ["US", "CA", "IT"], [], null].map((eligibleCountries, n) =>
      makePosting({ companyName: "Backfill & Sons", title: `Keeper ${n}`, eligibleCountries }),
    ),
  );
  const migration = env.TEST_MIGRATIONS.find(({ name }) => name.startsWith("0005_"));
  const backfill = migration?.queries.find((query) => query.includes("UPDATE `job`")) ?? "";
  await world.db.update(job).set({ fingerprint: null });
  await env.DB.prepare(backfill).run();
  const rows = await world.db
    .select({ fingerprint: job.fingerprint })
    .from(job)
    .where(like(job.requisitionKey, "backfill sons%"))
    .orderBy(job.title);
  expect(rows.map(({ fingerprint }) => fingerprint)).toEqual([
    "backfill sons|keeper 0|remote:IT",
    "backfill sons|keeper 1|remote:CA,IT,US",
    "backfill sons|keeper 2|remote:*",
    null,
  ]);
});
