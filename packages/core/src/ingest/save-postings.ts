import type { Db } from "@jobdash/db/client";
import { ingestRun, source } from "@jobdash/db/schema/ingest";
import { company, job, posting, postingDescription } from "@jobdash/db/schema/jobs";
import { and, eq, gte, inArray, notExists, sql, type SQL } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import type { Deps } from "../create-core";
import { insertIf } from "../insert-capped";
import { hashOf, plainText, sanitizeDescription } from "./description";
import { fingerprintOf } from "./fingerprint";
import { inList } from "../in-list";
import { companyKey, requisitionKeyOf } from "./matchable";
import { eligibleCountriesSchema, type NormalizedPosting } from "./normalized-posting";
import { refreshJobs } from "./refresh-jobs";
import { salaryColumns } from "./salary/index";

/** Later than this, the same company, title and place are another opening (ADR 0016). */
const SAME_JOB_WITHIN_MS = 30 * 24 * 60 * 60 * 1000;

/** Descriptions are long, so a batch holds a megabyte at most. */
const POSTINGS_PER_BATCH = 25;

const NEW_ROW = sql<number>`last_insert_rowid()`;

async function prepare(item: NormalizedPosting) {
  const { companyName, descriptionHtml, eligibleCountries, ...columns } = item;
  const html = sanitizeDescription(descriptionHtml);
  const nameKey = companyKey(companyName);
  const textPlain = plainText(html);
  return {
    company: { name: companyName, nameKey },
    posting: {
      ...columns,
      ...salaryColumns(item, textPlain),
      eligibleCountries: eligibleCountries && JSON.stringify(eligibleCountries),
      contentHash: await hashOf(item.title, html),
    },
    job: {
      requisitionKey: requisitionKeyOf(nameKey, item.title),
      fingerprint: fingerprintOf(item),
      title: item.title,
      workMode: item.workMode,
    },
    html,
    textPlain,
  };
}
type Prepared = Awaited<ReturnType<typeof prepare>>;

const isSame = (a: unknown, b: unknown) =>
  a instanceof Date && b instanceof Date ? a.getTime() === b.getTime() : a === b;

type Save = { runId: number; sourceKey: string; postings: NormalizedPosting[] };

/**
 * Stores what a source sent: new postings with their job, changes to known ones, and when each was
 * last seen. Saving the same postings again changes nothing, so a repeated step is safe. One that has
 * already expired isn't stored: some feeds go on sending those.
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
    .select({ posting, nameKey: company.nameKey, describedId: postingDescription.postingId })
    .from(posting)
    .innerJoin(company, eq(company.id, posting.companyId))
    .leftJoin(postingDescription, eq(postingDescription.postingId, posting.id))
    .where(
      and(
        eq(posting.sourceKey, run.sourceKey),
        inArray(posting.sourceId, inList(items.map((item) => item.posting.sourceId))),
      ),
    );
  const knownById = new Map(known.map((row) => [row.posting.sourceId, row]));
  const hasExpired = ({ posting: { expiresAt } }: Prepared) =>
    expiresAt !== null && expiresAt <= run.now;
  const added = items.filter((item) => !knownById.has(item.posting.sourceId) && !hasExpired(item));
  const changed = items.flatMap((item) => {
    const row = knownById.get(item.posting.sourceId);
    // A feed can hold one posting twice, not quite the same. The first one in a run counts.
    if (!row || row.posting.lastSeenRunId === run.id) return [];
    const same = (Object.keys(item.posting) as (keyof Prepared["posting"])[]).every((key) =>
      isSame(item.posting[key], row.posting[key]),
    );
    // One that was pruned and is listed again needs its text back. An expired one stays closed.
    const lacksText = row.describedId === null && !hasExpired(item);
    return same && item.company.nameKey === row.nameKey && !lacksText ? [] : [{ item, known: row }];
  });

  const touched = [...added, ...changed.map(({ item }) => item)].map(
    (item) => item.posting.sourceId,
  );
  const previousJobs = changed.map((change) => change.known.posting.jobId);
  const touchedJobs = sql`(select ${posting.jobId} from ${posting} where ${and(
    eq(posting.sourceKey, run.sourceKey),
    inArray(posting.sourceId, inList(touched)),
  )} union select value from json_each(${JSON.stringify(previousJobs)}))`;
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
    ...(touched.length > 0 ? refreshJobs(db, touchedJobs, run.now) : []),
  ]);
  return { new: added.length, updated: changed.length };
}

const companyIdOf = (item: Prepared) =>
  sql<number>`(select ${company.id} from ${company} where ${company.nameKey} = ${item.company.nameKey})`;

/** What a job starts with. The rest comes from its postings, at the end of the batch. */
const newJob = (run: Run, item: Prepared, firstSeenAt: Date) => ({
  ...item.job,
  companyId: companyIdOf(item),
  isRemote: false,
  italyEligible: false,
  postedAt: item.posting.postedAt ?? firstSeenAt,
  firstSeenAt,
  lastSeenAt: run.seenAt,
  updatedAt: run.now,
  seniority: "unknown",
  skillsStatus: "pending", // the dictionary step reads it, once every source is done
  skillWeightTotal: 0,
  skillCount: 0,
});

/**
 * The jobs a new posting could belong to. Never one that its source lists already: two postings of
 * one source are two openings, however alike they look.
 */
const matchingJobs = (db: Db, run: Run, fingerprint: string) =>
  db
    .select({ id: job.id })
    .from(job)
    .where(
      and(
        eq(job.fingerprint, fingerprint),
        gte(job.firstSeenAt, new Date(run.seenAt.getTime() - SAME_JOB_WITHIN_MS)),
        notExists(
          db
            .select({ id: posting.id })
            .from(posting)
            .where(and(eq(posting.jobId, job.id), eq(posting.sourceKey, run.sourceKey))),
        ),
      ),
    );

/**
 * Joins the one job that matches, or starts a new one when none does or more than one. The statements
 * look for it themselves, because another source may be saving at this moment. In this order: an
 * insert takes the id of the one before it.
 */
function insertPosting(db: Db, run: Run, item: Prepared): BatchItem<"sqlite">[] {
  const { fingerprint } = item.job;
  const matching = fingerprint ? matchingJobs(db, run, fingerprint) : null;
  // A job without a representative is the one that this batch has just started.
  const joined: SQL = matching
    ? sql`(${matching.orderBy(sql`${job.representativePostingId} is not null`).limit(1)})`
    : NEW_ROW;
  return [
    insertIf(
      db,
      job,
      newJob(run, item, run.seenAt),
      fingerprint
        ? sql`(select count(*) from (${matchingJobs(db, run, fingerprint)})) <> 1`
        : sql`true`,
    ),
    db.insert(posting).values({
      ...item.posting,
      sourceKey: run.sourceKey,
      jobId: joined,
      companyId: companyIdOf(item),
      isBacklog: run.isBacklog,
      firstSeenAt: run.seenAt,
      lastSeenAt: run.seenAt,
      lastSeenRunId: run.id,
      updatedAt: run.now,
    }),
    db.insert(postingDescription).values({
      postingId: NEW_ROW,
      htmlSanitized: item.html,
      textPlain: item.textPlain,
      contentHash: item.posting.contentHash,
    }),
    // The description's key is the posting's id.
    db
      .update(job)
      .set({ representativePostingId: sql`coalesce(${job.representativePostingId}, ${NEW_ROW})` })
      .where(
        eq(job.id, sql`(select ${posting.jobId} from ${posting} where ${posting.id} = ${NEW_ROW})`),
      ),
  ];
}

type Change = { item: Prepared; known: { posting: typeof posting.$inferSelect; nameKey: string } };

function updatePosting(db: Db, run: Run, { item, known }: Change): BatchItem<"sqlite">[] {
  const { id } = known.posting;
  const description = {
    htmlSanitized: item.html,
    textPlain: item.textPlain,
    contentHash: item.posting.contentHash,
  };
  return [
    ...(isSameOpening(item, known) ? [] : leaveJob(db, run, { item, known })),
    db
      .update(posting)
      .set({ ...item.posting, companyId: companyIdOf(item), updatedAt: run.now })
      .where(eq(posting.id, id)),
    db
      .insert(postingDescription)
      .values({ postingId: id, ...description })
      .onConflictDoUpdate({ target: postingDescription.postingId, set: description }),
  ];
}

function isSameOpening({ job: next }: Prepared, { posting: before, nameKey }: Change["known"]) {
  const eligibleCountries = eligibleCountriesSchema.parse(
    JSON.parse(before.eligibleCountries ?? "null"),
  );
  return (
    next.requisitionKey === requisitionKeyOf(nameKey, before.title) &&
    next.fingerprint === fingerprintOf({ ...before, companyName: nameKey, eligibleCountries })
  );
}

/**
 * A posting whose company, title or place has changed is another opening than its job's other
 * postings, so it starts a job of its own. If it is alone, the job changes with it.
 */
function leaveJob(db: Db, run: Run, { item, known }: Change): BatchItem<"sqlite">[] {
  const { id, jobId, firstSeenAt } = known.posting;
  const hasOthers = sql`exists (select 1 from ${posting} as other where other.job_id = ${jobId} and other.id <> ${id})`;
  return [
    insertIf(db, job, newJob(run, item, firstSeenAt), hasOthers),
    db
      .update(posting)
      .set({ jobId: sql`case when ${hasOthers} then ${NEW_ROW} else ${posting.jobId} end` })
      .where(eq(posting.id, id)),
    db
      .update(job)
      .set({ requisitionKey: item.job.requisitionKey, fingerprint: item.job.fingerprint })
      .where(
        eq(job.id, sql`(select ${posting.jobId} from ${posting} where ${posting.id} = ${id})`),
      ),
  ];
}
