/**
 * Turns a real response into a fixture: `pnpm fixtures:record <source> --file <response.json>`, or
 * `--run <id> --page <n>` for a raw copy of a production run (kept for 14 days). It never calls the
 * source. The structure stays; names, titles, texts, links, ids, dates and amounts become fictional.
 * Real responses belong in `feed-dumps/`, which git ignores. If any real text is left, nothing is written.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { parseArgs } from "node:util";
import { gunzipSync } from "node:zlib";
import { z } from "zod";
import { xmlItems } from "../apps/ingest/src/adapters/xml-items.ts";

const PER_PAGE = 8;
const NEWEST = Date.parse("2026-06-15T06:00:00Z");
const COMPANIES = ["Fiordo", "Cantiere Nove", "Scirocco Pay", "Velaria", "Mosaico", "Tessera"];
const PLACES = ["Harbour", "Lighthouse", "Orchard", "Quarry", "Viaduct", "Meadow", "Foundry"];
const WORDS =
  "paper boats cross the quiet harbour while seven lanterns count copper gulls above a sleepy orchard".split(
    " ",
  );

const item = z.record(z.string(), z.unknown());
type Item = z.infer<typeof item>;
const items = z.array(item).min(1);
const page = z.looseObject({ jobs: items });

const words = (count: number, from: number) =>
  Array.from({ length: count }, (_, n) => WORDS[(from + n) % WORDS.length]).join(" ");

const TAGS = new Set(
  "a p br div span ul ol li b strong i em u h1 h2 h3 h4 h5 h6 table tbody tr td th hr blockquote".split(
    " ",
  ),
);

/** The same tags without their attributes, around other words. */
function fictionalHtml(html: string, seed: number) {
  let position = seed;
  const parts = html.match(/<[^>]+>|[^<]+/g) ?? [];
  return parts
    .map((part) => {
      const tag = /^<(\/?)([a-z0-9]+)/i.exec(part);
      if (tag?.[2] === "a" && !tag[1]) return '<a href="https://company.example/">';
      // Anything else in angle brackets, such as an address, could be real text.
      if (tag?.[2] && !TAGS.has(tag[2].toLowerCase())) return " ";
      if (tag) return `<${tag[1]}${tag[2]}>`;
      if (!part.trim()) return " ";
      return words(Math.min(6, part.trim().split(/\s+/).length), (position += 5));
    })
    .join("");
}

const text = (value: unknown) => (typeof value === "string" ? value : "");

/**
 * For the sources whose jobs we sort by title. No real job is called this, and not all of them are
 * kinds that we keep.
 */
const ROLES = [
  "Software Lantern Engineer",
  "DevOps Lantern Engineer",
  "Sales Lantern Manager",
  "Data Lantern Analyst",
  "Product Lantern Designer",
  "Product Lantern Manager",
  "Account Lantern Keeper",
  "QA Lantern Engineer",
];

/** How each field of a source is recorded. A field that isn't listed stops the recording. */
type Fields = (context: { raw: Item; n: number; newest: number }) => Record<string, () => unknown>;
type Source = {
  extension: "json" | "xml";
  read: (body: string) => Item[];
  fields: Fields;
  /** Fields whose real values are fixed lists or amounts of a kind, so they say nothing about a job. */
  harmless: RegExp;
  /** Two items with the same one are the same kind: a source sends the same shapes over and over. */
  shapeOf: (raw: Item) => unknown[];
  publishedAt: (raw: Item) => string;
  write: (jobs: Item[], body: string) => Record<string, string>;
};
const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;

/** To the hour: an exact time would still point at the real posting. */
const dateFrom =
  (newest: number, write = (date: Date) => date.toISOString()) =>
  (value: unknown) =>
    typeof value === "string" && value
      ? write(new Date(NEWEST - Math.round((newest - Date.parse(value)) / 3_600_000) * 3_600_000))
      : value;

/** The envelope, without anything the source says about itself. */
const KEPT_OUTSIDE = ["apiVersion", "statusCode", "success"];
const jobicyFields: Fields = ({ raw, n, newest }) => {
  const id = 900_001 + n;
  const kind = text((raw.jobIndustry as unknown[])[0]);
  const title = kind.startsWith("Product")
    ? `${PLACES[n % PLACES.length]} ${n % 2 ? "Product Keeper" : "Operations Keeper"}`
    : `${PLACES[n % PLACES.length]} ${kind.split(/[ ,]/)[0]} Keeper`;
  const company = COMPANIES[n % COMPANIES.length] ?? "";
  const slug = company.toLowerCase().replaceAll(" ", "-");
  const isHourly = raw.salaryPeriod === "hourly";
  const date = dateFrom(newest);
  const same = (key: string) => () => raw[key];
  return {
    id: () => id,
    url: () => `https://jobicy.example/jobs/${id}`,
    jobSlug: () => `${id}`,
    jobTitle: () => title,
    companyName: () => company,
    companySlug: () => slug,
    companyLogo: () => `https://jobicy.example/logos/${slug}.png`,
    jobIndustry: same("jobIndustry"),
    jobType: same("jobType"),
    jobTypeSlugs: same("jobTypeSlugs"),
    jobLevelSlugs: same("jobLevelSlugs"),
    jobGeo: same("jobGeo"),
    jobLevel: same("jobLevel"),
    jobExcerpt: () => words(12, n),
    jobDescription: () => fictionalHtml(text(raw.jobDescription).slice(0, 1_500), n),
    pubDate: () => date(raw.pubDate),
    expiryDate: () => date(raw.expiryDate),
    salaryMin: () => (isHourly ? 40 : 60_000),
    salaryMax: () => (isHourly ? 55 : 80_000),
    salaryCurrency: same("salaryCurrency"),
    salaryPeriod: same("salaryPeriod"),
  };
};

const COMMON_PLACE = /^(|Worldwide|Asia|Europe|EMEA|Oceania|North America|U\.S\.|\w+ Only)$/;
const remoteokFields: Fields = ({ raw, n, newest }) => {
  const id = `${910_001 + n}`;
  const link = `https://remoteok.example/remote-jobs/${id}`;
  const date = dateFrom(newest)(raw.date);
  const isPaid = Boolean(raw.salary_min);
  return {
    slug: () => id,
    id: () => id,
    epoch: () => Date.parse(text(date)) / 1000,
    date: () => date,
    company: () => COMPANIES[(n + 2) % COMPANIES.length],
    company_logo: () => "",
    position: () => `${PLACES[n % PLACES.length]} ${ROLES[n % ROLES.length]}`,
    tags: () => ["paper", "boats"],
    description: () =>
      `${fictionalHtml(text(raw.description).slice(0, 1_500), n)} Please mention the word **LANTERN** and tag RMTkyLjAuMi4x when applying`,
    // A city may be in one real posting only.
    location: () => (COMMON_PLACE.test(text(raw.location)) ? raw.location : "Harbour"),
    apply_url: () => link,
    original: () => raw.original,
    verified: () => raw.verified,
    salary_min: () => (isPaid ? 60_000 : 0),
    salary_max: () => (isPaid ? 80_000 : 0),
    logo: () => "",
    url: () => link,
  };
};

const weworkremotelyFields: Fields = ({ raw, n, newest }) => {
  const link = `https://weworkremotely.example/remote-jobs/${920_001 + n}`;
  const date = dateFrom(newest, (value) => value.toUTCString().replace("GMT", "+0000"));
  const role = `${PLACES[(n + 4) % PLACES.length]} ${ROLES[n % ROLES.length]}`;
  return {
    title: () => `${COMPANIES[(n + 4) % COMPANIES.length]}: ${role}`,
    region: () => raw.region,
    country: () => raw.country,
    state: () => "",
    skills: () => (raw.skills ? "Paper folding" : ""),
    category: () => raw.category,
    type: () => raw.type,
    description: () => fictionalHtml(text(raw.description).slice(0, 1_500), n),
    pubDate: () => date(raw.pubDate),
    expires_at: () => date(raw.expires_at),
    guid: () => link,
    link: () => `${link}?utm_source=rss`,
    "media:content": () => "",
  };
};

/** Its dates are days, such as 23/12/2026. */
const turned = (date: string, from: string, to: string) => date.split(from).reverse().join(to);
const ITALIAN_ROLES = [
  "Sviluppatore Lanterne",
  "Sistemista Lanterne",
  "Analista Lanterne",
  "Data Lantern Engineer",
  "Tester Lanterne",
  "Guardiano Lanterne",
];
const iprogrammatoriFields: Fields = ({ raw, n, newest }) => {
  const id = `${930_001 + n}`;
  const date = dateFrom(newest)(turned(text(raw.date), "/", "-"));
  return {
    id: () => id,
    title: () => `${ITALIAN_ROLES[n % ITALIAN_ROLES.length]} ${PLACES[n % PLACES.length]}`,
    url: () => `https://iprogrammatori.example/lavoro/${id}.aspx`,
    content: () => `${words(12, n)}\n${words(8, n + 5)}`,
    city: () => raw.city,
    company: () => COMPANIES[(n + 1) % COMPANIES.length],
    requirements: () => words(8, n + 5),
    date: () => turned(text(date).slice(0, 10), "-", "/"),
    jobtype: () => raw.jobtype,
  };
};

const xml = (value: unknown) =>
  text(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const SOURCES: Record<string, Source> = {
  jobicy: {
    extension: "json",
    read: (body) => page.parse(JSON.parse(body)).jobs,
    fields: jobicyFields,
    harmless: /^(jobIndustry|job(Type|Level)(Slugs)?|jobGeo|salary\w*)$/,
    shapeOf: (raw) => [
      raw.jobIndustry,
      typeof raw.salaryMin,
      raw.salaryPeriod,
      text(raw.jobGeo).includes(","),
    ],
    publishedAt: (raw) => text(raw.pubDate),
    write(jobs, body) {
      const envelope = Object.fromEntries(
        Object.entries(page.parse(JSON.parse(body))).filter(([key]) => KEPT_OUTSIDE.includes(key)),
      );
      const pages = [jobs.slice(0, PER_PAGE), jobs.slice(PER_PAGE)].map((part, n) => ({
        ...envelope,
        jobCount: part.length,
        nextCursor: n === 0 ? "page-2" : null,
        hasMore: n === 0,
        jobs: part,
      }));
      return { "page-1.json": json(pages[0]), "page-2.json": json(pages[1]) };
    },
  },
  remoteok: {
    extension: "json",
    // The first element is a notice about the feed.
    read: (body) => items.parse(z.array(z.unknown()).parse(JSON.parse(body)).slice(1)),
    fields: remoteokFields,
    harmless: /^(location|original|verified|salary_\w+)$/,
    shapeOf: (raw) => [raw.location, Boolean(raw.salary_min)],
    publishedAt: (raw) => text(raw.date),
    write: (jobs) => ({
      "page-1.json": json([{ last_updated: NEWEST / 1000, legal: "A notice." }, ...jobs]),
    }),
  },
  weworkremotely: {
    extension: "xml",
    read: (body) => items.parse(xmlItems(body, { root: "rss", item: "item" })),
    fields: weworkremotelyFields,
    harmless: /^(region|country|category|type|skills)$/,
    shapeOf: (raw) => [raw.region, Boolean(raw.country)],
    publishedAt: (raw) => text(raw.pubDate),
    write: (jobs) => ({
      // A module and not a file of its own, so that every tool here can import it.
      "page-1.json": json({
        xml: `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>Jobs</title>${jobs
          .map(
            (job) =>
              `<item>${Object.entries(job)
                .map(([name, value]) => `<${name}>${xml(value)}</${name}>`)
                .join("")}</item>`,
          )
          .join("\n")}</channel></rss>\n`,
      }),
    }),
  },
  iprogrammatori: {
    extension: "xml",
    read: (body) => items.parse(xmlItems(body, { root: "iprogrammatori", item: "job" })),
    fields: iprogrammatoriFields,
    harmless: /^(city|jobtype|date)$/,
    shapeOf: (raw) => [raw.city],
    publishedAt: (raw) => turned(text(raw.date), "/", "-"),
    write: (jobs) => ({
      "page-1.json": json({
        xml: `<?xml version="1.0" encoding="utf-8"?>\n<iprogrammatori>${jobs
          .map(
            (job) =>
              `<job>${Object.entries(job)
                .map(([name, value]) => `<${name}>${xml(value)}</${name}>`)
                .join("")}</job>`,
          )
          .join("\n")}</iprogrammatori>\n`,
      }),
    }),
  },
};

/** Real text that is still in the recording: any whole value, or five words in a row. */
function findLeaks(real: Item[], recorded: Item[], harmless: RegExp) {
  const plain = (value: string) =>
    value
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  const haystack = recorded
    .flatMap((job) => Object.entries(job))
    .filter(([key]) => !harmless.test(key))
    .map(([, value]) => plain(String(value)))
    .join("\n");
  return real.flatMap((raw) =>
    Object.entries(raw).flatMap(([key, value]) => {
      if (harmless.test(key) || (typeof value !== "string" && typeof value !== "number")) return [];
      const whole = plain(String(value));
      const parts = whole.split(" ");
      const runs = parts.slice(0, -4).map((_, n) => parts.slice(n, n + 5).join(" "));
      const links = String(value).match(/https?:\/\/[^"\s<>]+/g) ?? [];
      const found = [whole, ...runs, ...links.map(plain)].some(
        (piece) => piece.length > 2 && haystack.includes(piece),
      );
      return found ? [key] : [];
    }),
  );
}

function stop(message: string): never {
  console.error(message);
  process.exit(1);
}

function readRaw(
  source: string,
  extension: string,
  options: { file?: string; run?: string; page: string },
) {
  if (options.file) return readFileSync(options.file, "utf8");
  if (!options.run) stop("Say which response: --file <response.json>, or --run <id>");
  const key = `raw/${source}/${z.coerce.number().int().parse(options.run)}/page-${z.coerce.number().int().parse(options.page)}.${extension}.gz`;
  const { status, stdout } = spawnSync(
    process.execPath,
    [
      ...["node_modules/wrangler/bin/wrangler.js", "r2", "object", "get"],
      ...[`jobdash-production/${key}`, "--remote", "--jurisdiction", "eu", "--pipe"],
    ],
    { maxBuffer: 50_000_000, env: { ...process.env, WRANGLER_SEND_METRICS: "false" } },
  );
  if (status !== 0) stop(`There is no raw copy ${key}. They are deleted after 14 days.`);
  return gunzipSync(stdout).toString("utf8");
}

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    file: { type: "string" },
    run: { type: "string" },
    page: { type: "string", default: "1" },
    out: { type: "string" },
  },
});
const [source = ""] = positionals;
const {
  extension,
  read,
  fields: fieldsOf,
  harmless,
  shapeOf,
  publishedAt,
  write,
} = SOURCES[source] ?? stop(`Say which source: ${Object.keys(SOURCES).join(", ")}`);
const body = readRaw(source, extension, options);
const real = read(body);

const picked = [...new Map(real.map((raw) => [shapeOf(raw).join(), raw])).values()].slice(
  0,
  PER_PAGE * 2,
);
const newest = Math.max(...picked.map((raw) => Date.parse(publishedAt(raw))));
const jobs = picked.map((raw, n) => {
  const fields = fieldsOf({ raw, n, newest });
  return Object.fromEntries(
    Object.keys(raw).map((key) => {
      const record = fields[key];
      if (!record) stop(`The source has a new field, "${key}". Say how to record it.`);
      return [key, record()];
    }),
  );
});

const leaks = [...new Set(findLeaks(real, jobs, harmless))];
// The names of the fields only: this may run where the output is public.
if (leaks.length > 0) stop(`Real text is left in: ${leaks.join(", ")}. Nothing was written.`);

const out = options.out ?? `apps/ingest/src/adapters/${source}/fixtures`;
for (const [name, content] of Object.entries(write(jobs, body))) {
  const file = `${out}/${name}`;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}
console.log(`Recorded ${jobs.length} fictional jobs in ${out}`);
