import type { Db } from "@jobdash/db/client";
import { ingestRun, source } from "@jobdash/db/schema/ingest";
import { company, job, posting, postingDescription } from "@jobdash/db/schema/jobs";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import type { Deps } from "../create-core";
import { indexJobs } from "../jobs/search-index";
import { hashOf, plainText, sanitizeDescription } from "./description";
import { scopesOf } from "./location";
import { companyKey, requisitionKeyOf } from "./matchable";
import type { NormalizedPosting } from "./normalized-posting";

/** Descriptions are long, so a batch holds a megabyte at most. */
const POSTINGS_PER_BATCH = 25;

/** A list as one parameter, because a statement takes at most 100. */
const inList = (values: (string | number)[]) =>
  sql`(select value from json_each(${JSON.stringify(values)}))`;

const NEW_ROW = sql<number>`last_insert_rowid()`;

async function prepare(item: NormalizedPosting) {
  const { companyName, descriptionHtml, eligibleCountries, ...columns } = item;
  const html = sanitizeDescription(descriptionHtml);
  const nameKey = companyKey(companyName);
  return {
    company: { name: companyName, nameKey },
    posting: {
      ...columns,
      eligibleCountries: eligibleCountries && JSON.stringify(eligibleCountries),
      contentHash: await hashOf(item.title, html),
    },
    job: {
      requisitionKey: requisitionKeyOf(nameKey, item.title),
      title: item.title,
      workMode: item.workMode,
      ...scopesOf(item),
    },
    html,
  };
}
type Prepared = Awaited<ReturnType<typeof prepare>>;

const isSame = (a: unknown, b: unknown) =>
  a instanceof Date && b instanceof Date ? a.getTime() === b.getTime() : a === b;

type Save = { runId: number; sourceKey: string; postings: NormalizedPosting[] };

/**
 * Stores what a source sent: new postings with their job, changes to known ones, and when each was
 * last seen. Saving the same postings again changes nothing, so a repeated step is safe.
 */
export async function savePostings({ db, clock }: Deps, { runId, sourceKey, postings }: Save) {
  const [context] = await db
    .select({ startedAt: ingestRun.startedAt, lastOkRunAt: source.lastOkRunAt })
    .from(ingestRun)
    .innerJoin(source, eq(source.key, sourceKey))
    .where(eq(ingestRun.id, runId));
  if (!context) throw new Error("There is no such run or source");
  const run = {
    id: runId,
    sourceKey,
    // One time for the whole run: the pages of one run were all first seen together.
    seenAt: context.startedAt,
    now: new Date(clock.now()),
    isBacklog: context.lastOkRunAt === null,
  };

  const unique = [...new Map(postings.map((item) => [item.sourceId, item])).values()];
  const total = { new: 0, updated: 0 };
  for (let start = 0; start < unique.length; start += POSTINGS_PER_BATCH) {
    const items = await Promise.all(unique.slice(start, start + POSTINGS_PER_BATCH).map(prepare));
    const saved = await saveBatch(db, run, items);
    total.new += saved.new;
    total.updated += saved.updated;
  }
  return total;
}

type Run = { id: number; sourceKey: string; seenAt: Date; now: Date; isBacklog: boolean };

async function saveBatch(db: Db, run: Run, items: Prepared[]) {
  const known = await db
    .select({ posting, nameKey: company.nameKey })
    .from(posting)
    .innerJoin(company, eq(company.id, posting.companyId))
    .where(
      and(
        eq(posting.sourceKey, run.sourceKey),
        inArray(posting.sourceId, inList(items.map((item) => item.posting.sourceId))),
      ),
    );
  const knownById = new Map(known.map((row) => [row.posting.sourceId, row]));
  const added = items.filter((item) => !knownById.has(item.posting.sourceId));
  const changed = items.flatMap((item) => {
    const row = knownById.get(item.posting.sourceId);
    if (!row) return [];
    const same = (Object.keys(item.posting) as (keyof Prepared["posting"])[]).every((key) =>
      isSame(item.posting[key], row.posting[key]),
    );
    return same && item.company.nameKey === row.nameKey ? [] : [{ item, known: row.posting }];
  });

  const touched = [...added, ...changed.map(({ item }) => item)].map(
    (item) => item.posting.sourceId,
  );
  const touchedJobs = sql`(select ${posting.jobId} from ${posting} where ${and(
    eq(posting.sourceKey, run.sourceKey),
    inArray(posting.sourceId, inList(touched)),
  )})`;
  await db.batch([
    db
      .insert(company)
      .values(items.map((item) => ({ ...item.company, createdAt: run.now })))
      .onConflictDoNothing({ target: company.nameKey }),
    ...added.flatMap((item) => insertPosting(db, run, item)),
    ...changed.flatMap((change) => updatePosting(db, run, change)),
    db
      .update(posting)
      .set({ lastSeenAt: run.seenAt, lastSeenRunId: run.id, missedOkRuns: 0 })
      .where(inArray(posting.id, inList(known.map((row) => row.posting.id)))),
    db
      .update(job)
      .set({ lastSeenAt: run.seenAt })
      .where(inArray(job.id, inList(known.map((row) => row.posting.jobId)))),
    ...(touched.length > 0 ? indexJobs(db, touchedJobs) : []),
  ]);
  return { new: added.length, updated: changed.length };
}

const companyIdOf = (item: Prepared) =>
  sql<number>`(select ${company.id} from ${company} where ${company.nameKey} = ${item.company.nameKey})`;

/** In this order: each insert takes the id of the one before it. */
function insertPosting(db: Db, run: Run, item: Prepared): BatchItem<"sqlite">[] {
  const seen = { firstSeenAt: run.seenAt, lastSeenAt: run.seenAt, updatedAt: run.now };
  return [
    db.insert(job).values({
      ...item.job,
      ...seen,
      companyId: companyIdOf(item),
      postedAt: item.posting.postedAt ?? run.seenAt,
    }),
    db.insert(posting).values({
      ...item.posting,
      ...seen,
      sourceKey: run.sourceKey,
      jobId: NEW_ROW,
      companyId: companyIdOf(item),
      isBacklog: run.isBacklog,
      lastSeenRunId: run.id,
    }),
    db.insert(postingDescription).values({
      postingId: NEW_ROW,
      htmlSanitized: item.html,
      textPlain: plainText(item.html),
      contentHash: item.posting.contentHash,
    }),
    // The description's key is the posting's id.
    db
      .update(job)
      .set({ representativePostingId: NEW_ROW })
      .where(
        eq(job.id, sql`(select ${posting.jobId} from ${posting} where ${posting.id} = ${NEW_ROW})`),
      ),
  ];
}

type Change = { item: Prepared; known: typeof posting.$inferSelect };

/** A job has one posting until postings are linked (1.4), so its fields follow that posting. */
function updatePosting(db: Db, run: Run, { item, known }: Change): BatchItem<"sqlite">[] {
  const companyId = companyIdOf(item);
  return [
    db
      .update(posting)
      .set({ ...item.posting, companyId, updatedAt: run.now })
      .where(eq(posting.id, known.id)),
    db
      .update(postingDescription)
      .set({
        htmlSanitized: item.html,
        textPlain: plainText(item.html),
        contentHash: item.posting.contentHash,
      })
      .where(eq(postingDescription.postingId, known.id)),
    db
      .update(job)
      .set({
        ...item.job,
        companyId,
        updatedAt: run.now,
        ...(item.posting.postedAt && { postedAt: item.posting.postedAt }),
      })
      .where(eq(job.id, known.jobId)),
  ];
}
