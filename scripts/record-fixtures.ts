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
const page = z.looseObject({ jobs: z.array(item).min(1) });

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

/** How each field of a source is recorded. A field that isn't listed stops the recording. */
const SOURCES: Record<
  string,
  (context: { raw: Item; n: number; newest: number }) => Record<string, () => unknown>
> = {
  jobicy: ({ raw, n, newest }) => {
    const id = 900_001 + n;
    const kind = text((raw.jobIndustry as unknown[])[0]);
    const title = kind.startsWith("Product")
      ? `${PLACES[n % PLACES.length]} ${n % 2 ? "Product Keeper" : "Operations Keeper"}`
      : `${PLACES[n % PLACES.length]} ${kind.split(/[ ,]/)[0]} Keeper`;
    const company = COMPANIES[n % COMPANIES.length] ?? "";
    const slug = company.toLowerCase().replaceAll(" ", "-");
    const isHourly = raw.salaryPeriod === "hourly";
    // To the hour: an exact time would still point at the real posting.
    const date = (value: unknown) =>
      typeof value === "string"
        ? new Date(
            NEWEST - Math.round((newest - Date.parse(value)) / 3_600_000) * 3_600_000,
          ).toISOString()
        : value;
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
  },
};
/** The envelope, without anything the source says about itself. */
const KEPT_OUTSIDE = ["apiVersion", "statusCode", "success"];
/** Fields whose real values are fixed lists or amounts of a kind, so they say nothing about a job. */
const HARMLESS = /^(jobIndustry|job(Type|Level)(Slugs)?|jobGeo|salary\w*)$/;

/** Real text that is still in the recording: any whole value, or five words in a row. */
function findLeaks(real: Item[], recorded: Item[]) {
  const plain = (value: string) =>
    value
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  const haystack = recorded
    .flatMap((job) => Object.entries(job))
    .filter(([key]) => !HARMLESS.test(key))
    .map(([, value]) => plain(String(value)))
    .join("\n");
  return real.flatMap((raw) =>
    Object.entries(raw).flatMap(([key, value]) => {
      if (HARMLESS.test(key) || (typeof value !== "string" && typeof value !== "number")) return [];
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

function readRaw(source: string, options: { file?: string; run?: string; page: string }) {
  if (options.file) return readFileSync(options.file, "utf8");
  if (!options.run) stop("Say which response: --file <response.json>, or --run <id>");
  const key = `raw/${source}/${z.coerce.number().int().parse(options.run)}/${z.coerce.number().int().parse(options.page)}.json.gz`;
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
const fieldsOf = SOURCES[source] ?? stop(`Say which source: ${Object.keys(SOURCES).join(", ")}`);
const real = page.parse(JSON.parse(readRaw(source, options)));

// One of each kind: a source sends the same shapes over and over.
const shapeOf = (raw: Item) =>
  [raw.jobIndustry, typeof raw.salaryMin, raw.salaryPeriod, text(raw.jobGeo).includes(",")].join();
const picked = [...new Map(real.jobs.map((raw) => [shapeOf(raw), raw])).values()].slice(
  0,
  PER_PAGE * 2,
);
const newest = Math.max(...picked.map((raw) => Date.parse(text(raw.pubDate))));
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
const envelope = Object.fromEntries(
  Object.entries(real).filter(([key]) => KEPT_OUTSIDE.includes(key)),
);
const pages = [jobs.slice(0, PER_PAGE), jobs.slice(PER_PAGE)].map((part, n) => ({
  ...envelope,
  jobCount: part.length,
  nextCursor: n === 0 ? "page-2" : null,
  hasMore: n === 0,
  jobs: part,
}));

const leaks = [...new Set(findLeaks(real.jobs, jobs))];
// The names of the fields only: this may run where the output is public.
if (leaks.length > 0) stop(`Real text is left in: ${leaks.join(", ")}. Nothing was written.`);

const out = options.out ?? `apps/ingest/src/adapters/${source}/fixtures`;
for (const [n, recorded] of pages.entries()) {
  const file = `${out}/page-${n + 1}.json`;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(recorded, null, 2)}\n`);
}
console.log(`Recorded ${jobs.length} fictional jobs in ${out}`);
