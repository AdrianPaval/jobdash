import type { Db } from "@jobdash/db/client";
import { source } from "@jobdash/db/schema/ingest";
import { company, job, jobSkill, posting, postingDescription } from "@jobdash/db/schema/jobs";
import { role, skill } from "@jobdash/db/schema/skills";
import { SEED } from "@jobdash/db/seed";
import { getTableColumns, inArray, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";
import { plainText, sanitizeDescription } from "../ingest/description";
import { fingerprintOf } from "../ingest/fingerprint";
import { companyKey, requisitionKeyOf } from "../ingest/matchable";
import { inList } from "../in-list";
import { refreshJobs } from "../ingest/refresh-jobs";
import { PERSONA } from "../sandbox/persona";
import { salaryColumns } from "../ingest/salary/index";
import { SCORING_VERSION, skillTotals, weightOf } from "../scoring/config";
import { parseTaxonomy } from "../skills/taxonomy";
import { sqlOf } from "./sql-of";

/** Fixed ids, so writing the catalog again updates it. Rows that a run adds later come after them. */
const FIRST_ID = 1_000_000;
/** Every so many jobs, a second source has the job too. Its postings' ids start here. */
const ALSO_ON_EVERY = 6;
const FIRST_OTHER_ID = 1_500_000;
/** The year of closed jobs has ids of its own too. */
const FIRST_PAST_ID = 2_000_000;
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const COMPANIES = [
  ..."Cantiere Nove|Brightwave Harbour|Fiordo|Scirocco Pay|Orsa Logistica|Quadro Lab|Velaria".split(
    "|",
  ),
  ..."Lanterna Assicura|Pontile Studio|Mosaico|Lumen Orchard|Tessera|Altopiano|Maretta Software".split(
    "|",
  ),
  "Consorzio Cooperativo dei Servizi Digitali dell’Alto Adriatico",
];
type Title = Pick<typeof job.$inferInsert, "title" | "seniority"> & { role: string };
const titled = (title: string, role: string, seniority: Title["seniority"] = "unknown"): Title => ({
  title,
  role,
  seniority,
});
const TITLES: Record<(typeof posting.$inferInsert)["category"], Title[]> = {
  software: [
    titled("Senior Full-Stack Engineer (TypeScript)", "full-stack-developer", "senior"),
    titled("Frontend Engineer", "front-end-developer"),
    titled("Backend Engineer, Go", "back-end-developer"),
    titled("Sviluppatore Full Stack React/Node", "full-stack-developer"),
    titled(
      "Sviluppatrice o sviluppatore Java per la piattaforma dei pagamenti internazionali",
      "back-end-developer",
    ),
  ],
  data: [
    titled("Data Engineer", "data-engineer"),
    titled("Staff Engineer, Data Platform", "data-engineer", "lead"),
    titled("Analista dati", "data-analyst"),
  ],
  devops: [
    titled("DevOps Engineer", "devops-engineer"),
    titled("Site Reliability Engineer", "site-reliability-engineer"),
    titled("Sistemista cloud", "cloud-engineer"),
  ],
  qa: [titled("QA Engineer", "qa-engineer"), titled("Tester software", "qa-engineer")],
  design: [
    titled("Product Designer", "product-designer"),
    titled("UX/UI Designer", "ux-ui-designer"),
    titled("Designer di interfacce", "ux-ui-designer"),
  ],
  product: [
    titled("Product Manager", "product-manager"),
    titled("Senior Product Owner", "product-owner", "senior"),
  ],
  it_support: [
    titled("IT Support Specialist", "it-support-specialist"),
    titled("Tecnico di assistenza informatica", "it-support-specialist"),
  ],
  security: [
    titled("Security Engineer", "security-engineer"),
    titled("Analista di sicurezza informatica", "security-analyst"),
  ],
};
/** Far more companies for the past, because insights count a title only once in 90 days for each. */
const PAST_COMPANIES = "Aurora Brezza Corallo Duna Eco Faro Golfo Isola Laguna Marea Nebbia Onda"
  .split(" ")
  .flatMap((name) =>
    "Labs|Digitale|Systems|& Figli|Works|Studio|Cloud|Software|Servizi|Data|Mobile|Group"
      .split("|")
      .flatMap((kind) => [`${name} ${kind}`, `Nuova ${name} ${kind}`]),
  );
const FRONTEND = "front-end-developer";
/**
 * Half of the past's jobs are for frontend developers, so that every scope has enough of one role. A quarter
 * are for software engineers, the target of the demo persona, so that a guest sees a market fit.
 */
const PAST_FRONTEND = [
  titled("Frontend Engineer", FRONTEND),
  titled("Senior Frontend Engineer", FRONTEND, "senior"),
  titled("React Developer", FRONTEND),
  titled("Sviluppatore front-end", FRONTEND),
];
const PAST_ENGINEERS = [
  titled("Software Engineer", PERSONA.roleSlug),
  titled("Senior Software Engineer", PERSONA.roleSlug, "senior"),
  titled("Software Engineer, Payments", PERSONA.roleSlug),
  titled("Ingegnere del software", PERSONA.roleSlug),
];
const list = (slugs: string) => slugs.split(" ");
/** What each kind of job may ask for, by the slugs of the curated list. */
const SKILLS: Record<keyof typeof TITLES, string[]> = {
  software: list(
    "typescript javascript react node-js java spring-boot postgresql docker git rest-api microservices unit-testing",
  ),
  data: list(
    "python sql spark airflow dbt snowflake postgresql etl data-modeling power-bi machine-learning kafka",
  ),
  devops: list(
    "kubernetes terraform aws azure linux docker ansible prometheus grafana ci-cd python infrastructure-as-code",
  ),
  qa: list(
    "selenium playwright cypress test-automation manual-testing postman jira sql java ci-cd",
  ),
  design: list(
    "figma prototyping ux-design ui-design ux-research design-systems accessibility wireframing",
  ),
  product: list(
    "jira roadmapping backlog-management user-stories product-discovery sql ab-testing",
  ),
  it_support: list(
    "windows active-directory microsoft-365 technical-support ticketing networking hardware-maintenance",
  ),
  security: list(
    "information-security siem penetration-testing vulnerability-management python iam cloud-security linux",
  ),
};
const FOR_ANYONE = list("agile english italian teamwork problem-solving communication autonomy");
/** How likely a job is to ask for a skill. */
const ASKED = 0.55;
/** For this one, a year ago and today, so that the trends have something to show. */
const CHANGING: Record<string, [number, number]> = { react: [0.35, 0.75] };
/** Every so many jobs, one names no skill at all. */
const NO_SKILLS_EVERY = 10;

const CATEGORY_OF = new Map(
  parseTaxonomy(SEED).skills.map(({ slug, category }) => [slug, category]),
);
const weightOfSlug = (slug: string) => {
  const category = CATEGORY_OF.get(slug);
  if (!category) throw new Error(`The seed has no skill "${slug}"`);
  return weightOf("unspecified", category);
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

/** What half of the jobs say they pay, and more of those in Italy, in the shapes that real ones do. By the job's number, so that the rest stays as it was. */
function statedSalary(n: number, country?: string | null): Parameters<typeof salaryColumns>[0] {
  const none = { salaryMin: null, salaryMax: null, salaryCurrency: null, salaryPeriod: null };
  if (n % 4 > (country === "IT" ? 2 : 1)) return none;
  const step = (n * 37) % 11;
  if (n % 40 === 0)
    return { ...none, salaryMin: 2_000 + step * 100, salaryCurrency: "EUR", salaryPeriod: "month" };
  if (n % 40 === 1)
    return { ...none, salaryMax: 250 + step * 10, salaryCurrency: "EUR", salaryPeriod: "day" };
  const [start, currency] = country === "IT" ? [28_000, "EUR"] : [70_000, "USD"];
  const salaryMin = start + step * 2_500;
  const range = { salaryMin, salaryMax: salaryMin + 12_000 };
  return { ...range, salaryCurrency: currency, salaryPeriod: "year" };
}

type Options = { count: number; seed: number; now: Date };
type Category = keyof typeof TITLES;
/** What tells the jobs of today from those of the past. */
type Kind = {
  firstId: number;
  companies: string[];
  pickTitle: (pick: <T>(values: readonly T[]) => T) => { category: Category; title: Title };
  /** They were published over this many days before `now`. */
  days: number;
  areClosed: boolean;
};

/**
 * Fictional jobs, some of them on two sources, published over the 30 days before `now`. It stands in for a
 * month of runs in local databases, previews and journeys (ADR 0024).
 */
export const buildFixtureCatalog = (options: Options) =>
  buildRows(options, {
    firstId: FIRST_ID,
    companies: COMPANIES,
    pickTitle: (pick) => {
      const category = pick(Object.keys(TITLES) as Category[]);
      return { category, title: pick(TITLES[category]) };
    },
    days: 30,
    areClosed: false,
  });

/**
 * Fictional jobs of the year before `now`, all closed, so that Search never shows them and the insights
 * count them (ADR 0025).
 */
export const buildFixtureHistory = (options: Options) =>
  buildRows(options, {
    firstId: FIRST_PAST_ID,
    companies: PAST_COMPANIES,
    pickTitle: (pick) => {
      const titles = pick([PAST_FRONTEND, PAST_FRONTEND, PAST_ENGINEERS, null]);
      if (titles) return { category: "software", title: pick(titles) };
      const category = pick(Object.keys(TITLES) as Category[]);
      return { category, title: pick(TITLES[category]) };
    },
    days: 365,
    areClosed: true,
  });

function buildRows({ count, seed, now }: Options, kind: Kind) {
  const random = randomFrom(seed);
  const pick = <T>(values: readonly T[]) => values[Math.floor(random() * values.length)] as T;
  return Array.from({ length: count }, (_, n) => {
    const id = kind.firstId + n;
    const companyName = pick(kind.companies);
    const { category, title: picked } = kind.pickTitle(pick);
    const { title, role: roleSlug, seniority } = picked;
    const place = pick(PLACES);
    const postedAt = new Date(now.getTime() - Math.floor(random() * kind.days * 24) * HOUR);
    const nameKey = companyKey(companyName);
    const eligibleCountries = JSON.parse(place.eligibleCountries ?? "null") as string[] | null;
    // Open for up to 45 days, and closed by now.
    const openFor = kind.areClosed
      ? Math.min((1 + random() * 44) * DAY, (now.getTime() - postedAt.getTime()) * 0.9)
      : null;
    const closedAt =
      openFor === null ? null : new Date(postedAt.getTime() + Math.floor(openFor / HOUR) * HOUR);
    const seen = { firstSeenAt: postedAt, lastSeenAt: closedAt ?? now, updatedAt: postedAt };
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
      ...salaryColumns(statedSalary(n, place.country), ""),
      postedAt,
      isBacklog: false,
      lastSeenRunId: 0,
      ...seen,
    };
    const skills =
      n % NO_SKILLS_EVERY === NO_SKILLS_EVERY - 1
        ? []
        : [...SKILLS[category], ...FOR_ANYONE].filter((slug) => {
            const [before, after] = (kind.areClosed && CHANGING[slug]) || [ASKED, ASKED];
            const ago = (now.getTime() - postedAt.getTime()) / (kind.days * DAY);
            return random() < after + (before - after) * ago;
          });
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
        seniority,
        skillsStatus: "dictionary" as const,
        skillsContentHash: contentHash,
        scoringVersion: SCORING_VERSION,
        taxonomyVersion: SEED.version,
        ...skillTotals(skills.map(weightOfSlug)),
      },
      role: roleSlug,
      skills,
      posting: {
        ...listed,
        id,
        sourceKey: "jobicy",
        url,
        applyUrl: `${url}/apply`,
        expiresAt: new Date(postedAt.getTime() + 60 * DAY),
        ...(closedAt && { closedAt, closeReason: "status_closed" as const }),
      },
      otherPosting:
        !kind.areClosed && n % ALSO_ON_EVERY === 0
          ? {
              ...listed,
              id: FIRST_OTHER_ID + n,
              sourceKey: "remoteok",
              url: otherUrl,
              applyUrl: otherUrl,
              expiresAt: null,
            }
          : null,
      // Nobody can open a closed job, and the texts are most of the catalog.
      description: kind.areClosed
        ? null
        : {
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

/** A statement takes at most 100 parameters, so three rows, or two of a posting. */
const ROWS = 3;
const POSTINGS = 2;
const chunksOf = <T>(rows: T[], size = ROWS) =>
  Array.from({ length: Math.ceil(rows.length / size) }, (_, n) =>
    rows.slice(n * size, (n + 1) * size),
  );

/** `ON CONFLICT DO UPDATE` with every column of the new row but these. */
const replaceAllBut = (table: SQLiteTable, kept: string[]) =>
  Object.fromEntries(
    Object.entries(getTableColumns(table))
      .filter(([key]) => !kept.includes(key))
      .map(([key, column]) => [key, sql.raw(`excluded."${column.name}"`)]),
  );

const JOBS_PER_STATEMENT = 200;

/** The skills of the catalog's jobs, in place of those that an older copy gave them. */
const skillStatements = (db: Db, catalog: FixtureCatalog) =>
  chunksOf(catalog, JOBS_PER_STATEMENT).flatMap((jobs) => {
    const rows = jobs.flatMap((row) =>
      row.skills.map((slug) => ({ jobId: row.job.id, slug, weight: weightOfSlug(slug) })),
    );
    return [
      db.delete(jobSkill).where(inArray(jobSkill.jobId, inList(jobs.map((row) => row.job.id)))),
      db
        .insert(jobSkill)
        .select(
          sql`select value ->> 'jobId', ${skill.id}, 'unspecified', 'dict', ${skill.labelEn}, value ->> 'weight' from json_each(${JSON.stringify(rows)}) inner join ${skill} on ${skill.slug} = value ->> 'slug' where true`,
        ),
    ];
  });

function describe(db: Db, rows: FixtureCatalog) {
  const descriptions = rows.flatMap(({ description }) => description ?? []);
  if (descriptions.length === 0) return [];
  return [
    db
      .insert(postingDescription)
      .values(descriptions)
      .onConflictDoUpdate({
        target: postingDescription.postingId,
        set: replaceAllBut(postingDescription, ["postingId"]),
      }),
  ];
}

/** Writes the catalog, or brings an older copy of it up to date. */
export function catalogStatements(db: Db, catalog: FixtureCatalog): Statements {
  const companyIdOf = (row: FixtureCatalog[number]) =>
    sql<number>`(select ${company.id} from ${company} where ${company.nameKey} = ${row.company.nameKey})`;
  const companies = [...new Map(catalog.map((row) => [row.company.nameKey, row.company])).values()];
  const ids = catalog.map((row) => row.job.id);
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
        .values(
          rows.map((row) => ({
            ...row.job,
            companyId: companyIdOf(row),
            roleId: sql<number>`(select ${role.id} from ${role} where ${role.slug} = ${row.role})`,
          })),
        )
        .onConflictDoUpdate({
          target: job.id,
          set: replaceAllBut(job, ["id", "representativePostingId"]),
        }),
      ...chunksOf(rows, POSTINGS).map((some) =>
        db
          .insert(posting)
          .values(some.map((row) => ({ ...row.posting, companyId: companyIdOf(row) })))
          .onConflictDoUpdate({ target: posting.id, set: replaceAllBut(posting, ["id"]) }),
      ),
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
      ...describe(db, rows),
    ]),
    ...skillStatements(db, catalog),
    ...refreshJobs(
      db,
      sql`(select ${job.id} from ${job} where ${job.id} between ${Math.min(...ids)} and ${Math.max(...ids)})`,
      lastOkRunAt,
    ),
  ];
}

/** The same as one SQL text with a statement per line, for `wrangler d1 execute` and `D1Database.exec`. */
export const catalogSql = (db: Db, catalog: FixtureCatalog) =>
  sqlOf(catalogStatements(db, catalog));
