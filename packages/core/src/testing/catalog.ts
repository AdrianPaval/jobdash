import type { Db } from "@jobdash/db/client";
import { source } from "@jobdash/db/schema/ingest";
import { company, job, posting, postingDescription } from "@jobdash/db/schema/jobs";
import { getTableColumns, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { SQLiteSyncDialect, type SQLiteTable } from "drizzle-orm/sqlite-core";
import { plainText, sanitizeDescription } from "../ingest/description";
import { fingerprintOf } from "../ingest/fingerprint";
import { companyKey, requisitionKeyOf } from "../ingest/matchable";
import { refreshJobs } from "../ingest/refresh-jobs";

/** Fixed ids, so writing the catalog again updates it. Rows that a run adds later come after them. */
const FIRST_ID = 1_000_000;
/** Every so many jobs, a second source has the job too. Its postings' ids start here. */
const ALSO_ON_EVERY = 6;
const FIRST_OTHER_ID = 1_500_000;
const HOUR = 60 * 60 * 1000;

const COMPANIES = [
  ..."Cantiere Nove|Brightwave Harbour|Fiordo|Scirocco Pay|Orsa Logistica|Quadro Lab|Velaria".split(
    "|",
  ),
  ..."Lanterna Assicura|Pontile Studio|Mosaico|Lumen Orchard|Tessera|Altopiano|Maretta Software".split(
    "|",
  ),
  "Consorzio Cooperativo dei Servizi Digitali dell’Alto Adriatico",
];
const TITLES: Record<(typeof posting.$inferInsert)["category"], string[]> = {
  software: [
    "Senior Full-Stack Engineer (TypeScript)",
    "Frontend Engineer",
    "Backend Engineer, Go",
    "Sviluppatore Full Stack React/Node",
    "Sviluppatrice o sviluppatore Java per la piattaforma dei pagamenti internazionali",
  ],
  data: ["Data Engineer", "Staff Engineer, Data Platform", "Analista dati"],
  devops: ["DevOps Engineer", "Site Reliability Engineer", "Sistemista cloud"],
  qa: ["QA Engineer", "Tester software"],
  design: ["Product Designer", "UX/UI Designer", "Designer di interfacce"],
  product: ["Product Manager", "Senior Product Owner"],
  it_support: ["IT Support Specialist", "Tecnico di assistenza informatica"],
  security: ["Security Engineer", "Analista di sicurezza informatica"],
};
type Place = Pick<
  typeof posting.$inferInsert,
  "workMode" | "eligibleCountries" | "locationText" | "city" | "country"
>;
const remote = (locationText: string, countries: string[]): Place => ({
  workMode: "remote",
  eligibleCountries: JSON.stringify(countries),
  locationText,
});
const inCity = (workMode: "hybrid" | "onsite", city: string, country: string): Place => ({
  workMode,
  eligibleCountries: null,
  locationText: `${city}, ${country}`,
  city,
  country,
});
/** All three scopes: remote, Italy and the rest. */
const PLACES: Place[] = [
  remote("Anywhere", []),
  remote("Italy, UK", ["IT", "GB"]),
  remote("USA", ["US"]),
  remote(
    "Belgium, Croatia, Denmark, Hungary, Ireland, Italy, Netherlands, Poland, Portugal, Spain",
    [..."BE HR DK HU IE IT NL PL PT ES".split(" ")],
  ),
  inCity("hybrid", "Milano", "IT"),
  inCity("onsite", "Torino", "IT"),
  inCity("hybrid", "Stockholm", "SE"),
  { workMode: "unknown", eligibleCountries: null, locationText: null },
];

const PARAGRAPH =
  "<p>The work is quiet and the tide tables are always up to date. We meet once a day, for ten minutes, " +
  "and write the rest down so that nobody has to ask twice.</p>";

/**
 * Long enough to scroll, with the formatting that real ones have, and with what must be taken out.
 * On one line, because `D1Database.exec` takes a statement per line.
 */
const descriptionOf = (companyName: string) =>
  sanitizeDescription(
    [
      `<p><strong>${companyName}</strong> is looking for a colleague. This job is made up.</p>`,
      `<script>document.title = "hacked"</script><img src="x" onerror="document.title = 'hacked'">`,
      "<h2>What you will do</h2><ul><li>Keep the harbour lights on, and write down how.</li>",
      "<li>Review the work of others with care.</li></ul>",
      PARAGRAPH.repeat(6),
      "<h2>What we offer</h2><ol><li>A desk with a view of a lighthouse.</li><li>Time to learn.</li></ol>",
      '<p>Read more on <a href="https://jobicy.example/about">our page</a>.</p>',
    ].join(""),
  );

/** Numbers from 0 to 1 that are the same for the same seed (mulberry32). */
function randomFrom(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}

type Options = { count: number; seed: number; now: Date };

/**
 * Fictional jobs, some of them on two sources, published over the 30 days before `now`. It stands in for a
 * month of runs in local databases, previews and journeys (ADR 0024).
 */
export function buildFixtureCatalog({ count, seed, now }: Options) {
  const random = randomFrom(seed);
  const pick = <T>(values: readonly T[]) => values[Math.floor(random() * values.length)] as T;
  return Array.from({ length: count }, (_, n) => {
    const id = FIRST_ID + n;
    const companyName = pick(COMPANIES);
    const category = pick(Object.keys(TITLES) as (keyof typeof TITLES)[]);
    const title = pick(TITLES[category]);
    const place = pick(PLACES);
    const postedAt = new Date(now.getTime() - Math.floor(random() * 30 * 24) * HOUR);
    const nameKey = companyKey(companyName);
    const eligibleCountries = JSON.parse(place.eligibleCountries ?? "null") as string[] | null;
    const seen = { firstSeenAt: postedAt, lastSeenAt: now, updatedAt: postedAt };
    const url = `https://jobicy.example/jobs/${id}`;
    const contentHash = `catalog-${id}`;
    const html = descriptionOf(companyName);
    const listed = {
      jobId: id,
      sourceId: `catalog-${id}`,
      title,
      category,
      contentHash,
      hasFullDescription: true,
      ...place,
      postedAt,
      isBacklog: false,
      lastSeenRunId: 0,
      ...seen,
    };
    const otherUrl = `https://remoteok.example/jobs/${id}`;
    return {
      company: { name: companyName, nameKey, createdAt: now },
      job: {
        id,
        requisitionKey: requisitionKeyOf(nameKey, title),
        fingerprint: fingerprintOf({
          companyName,
          title,
          workMode: place.workMode,
          eligibleCountries,
          locationText: place.locationText ?? null,
          city: place.city ?? null,
          country: place.country ?? null,
        }),
        title,
        workMode: place.workMode,
        postedAt,
        isRemote: false, // the last statement works these two out
        italyEligible: false,
        ...seen,
      },
      posting: {
        ...listed,
        id,
        sourceKey: "jobicy",
        url,
        applyUrl: `${url}/apply`,
        expiresAt: new Date(postedAt.getTime() + 60 * 24 * HOUR),
      },
      otherPosting:
        n % ALSO_ON_EVERY === 0
          ? {
              ...listed,
              id: FIRST_OTHER_ID + n,
              sourceKey: "remoteok",
              url: otherUrl,
              applyUrl: otherUrl,
              expiresAt: null,
            }
          : null,
      description: {
        postingId: id,
        htmlSanitized: html,
        textPlain: plainText(html).replaceAll("\n", " "),
        contentHash,
      },
    };
  });
}

export type FixtureCatalog = ReturnType<typeof buildFixtureCatalog>;
type Statements = [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]];

/** A statement takes at most 100 parameters, so three of the widest rows. */
const ROWS = 3;
const chunksOf = <T>(rows: T[]) =>
  Array.from({ length: Math.ceil(rows.length / ROWS) }, (_, n) =>
    rows.slice(n * ROWS, (n + 1) * ROWS),
  );

/** `ON CONFLICT DO UPDATE` with every column of the new row but these. */
const replaceAllBut = (table: SQLiteTable, kept: string[]) =>
  Object.fromEntries(
    Object.entries(getTableColumns(table))
      .filter(([key]) => !kept.includes(key))
      .map(([key, column]) => [key, sql.raw(`excluded."${column.name}"`)]),
  );

/** Writes the catalog, or brings an older copy of it up to date. */
export function catalogStatements(db: Db, catalog: FixtureCatalog): Statements {
  const companyIdOf = (row: FixtureCatalog[number]) =>
    sql<number>`(select ${company.id} from ${company} where ${company.nameKey} = ${row.company.nameKey})`;
  const companies = [...new Map(catalog.map((row) => [row.company.nameKey, row.company])).values()];
  const lastOkRunAt = new Date(Math.max(...catalog.map((row) => row.job.lastSeenAt.getTime())));
  return [
    db
      .insert(source)
      .values(["jobicy", "remoteok"].map((key) => ({ key, adapter: key, lastOkRunAt })))
      .onConflictDoUpdate({ target: source.key, set: { lastOkRunAt } }),
    ...chunksOf(companies).map((rows) => db.insert(company).values(rows).onConflictDoNothing()),
    ...chunksOf(catalog).flatMap((rows) => [
      db
        .insert(job)
        .values(rows.map((row) => ({ ...row.job, companyId: companyIdOf(row) })))
        .onConflictDoUpdate({
          target: job.id,
          set: replaceAllBut(job, ["id", "representativePostingId"]),
        }),
      db
        .insert(posting)
        .values(rows.map((row) => ({ ...row.posting, companyId: companyIdOf(row) })))
        .onConflictDoUpdate({ target: posting.id, set: replaceAllBut(posting, ["id"]) }),
      ...rows.flatMap((row) =>
        row.otherPosting
          ? [
              db
                .insert(posting)
                .values({ ...row.otherPosting, companyId: companyIdOf(row) })
                .onConflictDoUpdate({ target: posting.id, set: replaceAllBut(posting, ["id"]) }),
            ]
          : [],
      ),
      db
        .insert(postingDescription)
        .values(rows.map((row) => row.description))
        .onConflictDoUpdate({
          target: postingDescription.postingId,
          set: replaceAllBut(postingDescription, ["postingId"]),
        }),
    ]),
    ...refreshJobs(
      db,
      sql`(select ${job.id} from ${job} where ${job.id} >= ${FIRST_ID} and ${job.id} < ${FIRST_ID + catalog.length})`,
      lastOkRunAt,
    ),
  ];
}

/** The same as one SQL text with a statement per line, for `wrangler d1 execute` and `D1Database.exec`. */
export function catalogSql(db: Db, catalog: FixtureCatalog) {
  const dialect = new SQLiteSyncDialect();
  return catalogStatements(db, catalog)
    .map((statement) => {
      const { getSQL } = statement as unknown as { getSQL: () => ReturnType<typeof sql> };
      const { sql: text } = dialect.sqlToQuery(getSQL.call(statement).inlineParams());
      return `${text.replace(/\s*\n\s*/g, " ")};`;
    })
    .join("\n");
}
