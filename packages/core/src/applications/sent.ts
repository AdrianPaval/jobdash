import type { Db } from "@jobdash/db/client";
import { application, applicationEvent, type SENT_STATUSES } from "@jobdash/db/schema/application";
import {
  and,
  asc,
  desc,
  eq,
  exists,
  inArray,
  isNull,
  ne,
  sql,
  type SQL,
  type SQLWrapper,
} from "drizzle-orm";
import { can, type Actor } from "../access/index";
import { createAccount } from "../account/index";
import type { Deps } from "../create-core";
import type { CvLanguage } from "../cv/content";
import {
  copiesOf,
  freezeCv,
  isOwnCv,
  keepCopy,
  readCopy,
  releaseCopies,
  type SentCv,
} from "../cv/snapshot";
import { insertIf } from "../insert-capped";
import { jobIsOpen, jobRowsOf } from "../jobs/by-id";
import { toJobRow, type JobRow } from "../jobs/job-row";
import { fail, ok, type Result } from "../result";
import { createScoring } from "../scoring/market-fit";
import { APPLICATION_CAPS } from "./limits";
import type {
  ChangeNotes,
  ChangeSentCv,
  ExternalChanges,
  ExternalJob,
  ListView,
  MarkSent,
  NewExternal,
  NextStep,
} from "./schemas";

export type SentStatus = (typeof SENT_STATUSES)[number];
/** A move, and the calendar day it happened: `YYYY-MM-DD`. */
export type Move = { status: SentStatus; on: string };

type Tracked<Status> = {
  id: string;
  status: Status;
  /** In the order things happened. The last one is where it stands. Empty until it is sent. */
  history: Move[];
  /** Null while it is listed. An external job's is only right to the day. */
  closedAt: Date | null;
  /** The copy of the CV that was sent. Null when none was recorded. */
  cv: {
    /** The CV that it is a copy of. Null once that was deleted. */
    cvId: string | null;
    name: string;
    language: CvLanguage;
    recordedAt: Date;
  } | null;
  /** Null on one that is finished, too. */
  nextStep: NextStep | null;
  notes: string | null;
} & (
  | { job: JobRow; external: null }
  | { job: null; external: { title: string; company: string; url: string | null } }
);

/** An application that was sent. */
export type SentApplication = Tracked<SentStatus>;
/** One that was sent, or a job that is only saved. */
export type Application = SentApplication | Tracked<"saved">;

const isNotSaved = (one: Application): one is SentApplication => one.status !== "saved";

const ACTIVE = ["applied", "interviewing", "offer"] as const;
export const FINISHED = ["rejected", "withdrawn"] as const;
const DAY = 24 * 60 * 60 * 1000;

/** Whether it can't be the user's own day yet. Where it is earliest it is tomorrow in UTC, never later. */
export const isTooLate = (day: string, now: number) =>
  day > new Date(now + DAY).toISOString().slice(0, 10);

/** Whether an application still uses this copy of a CV. */
const isUsedCopy = (db: Db) => (id: SQLWrapper) =>
  exists(
    db.select({ id: application.id }).from(application).where(eq(application.cvSnapshotId, id)),
  );

/** For a batch that let go of copies. */
export const releaseUnusedCopies = (db: Db, userId: string) =>
  releaseCopies(db, userId, isUsedCopy(db));

/** The applications that were sent, and how they became so. */
export const createSentApplications = (deps: Deps, actor: Actor) => {
  const { db, clock, ids } = deps;
  const { userId } = actor;
  const mayManage = can(actor.role, "application:manage");
  const isMine = eq(application.userId, userId);
  const isSaved = and(isMine, eq(application.status, "saved"));
  const isSent = and(isMine, ne(application.status, "saved"));
  const some = (where: SQL | undefined) =>
    exists(db.select({ id: application.id }).from(application).where(where));

  /** The order in which the CV's skills print today (ADR 0026). */
  const demandFor = async (cvId: string) => {
    const scope = await createAccount(deps, actor).scope();
    if (!scope.ok) return [];
    const market = await createScoring(deps, actor).marketFit({ cvId, scope: scope.value });
    return market.ok && market.value.status === "ok" ? market.value.skills.map(({ id }) => id) : [];
  };

  const waitingLongest = [
    // What is planned first, the earliest day on top. Then the ones that wait longest.
    asc(isNull(application.nextStepOn)),
    asc(application.nextStepOn),
    asc(application.statusSince),
    asc(application.createdAt),
    asc(application.id),
  ];
  const latest = [desc(application.statusSince), desc(application.updatedAt), asc(application.id)];

  /** Saved ones too. */
  const readAll = async (
    which: SQL | undefined,
    order = waitingLongest,
  ): Promise<Application[]> => {
    const where = and(isMine, which);
    const [rows, events, jobs, copies] = await db.batch([
      db
        .select()
        .from(application)
        .where(where)
        .orderBy(...order),
      db
        .select({
          applicationId: applicationEvent.applicationId,
          status: applicationEvent.status,
          on: applicationEvent.happenedOn,
        })
        .from(applicationEvent)
        .where(
          inArray(
            applicationEvent.applicationId,
            db.select({ id: application.id }).from(application).where(where),
          ),
        )
        .orderBy(asc(applicationEvent.createdAt), asc(applicationEvent.id)),
      jobRowsOf(db, db.select({ id: application.jobId }).from(application).where(where)),
      copiesOf(
        db,
        userId,
        db.select({ id: application.cvSnapshotId }).from(application).where(where),
      ),
    ]);
    const jobOf = new Map(jobs.map((found) => [found.row.id, found]));
    const copyOf = new Map(copies.map(({ id, ...copy }) => [id, copy]));
    return rows.flatMap((row): Application[] => {
      const { id, status, externalTitle: title, externalCompany: company } = row;
      const copy = copyOf.get(row.cvSnapshotId ?? "");
      const shared = {
        ...{ id, status },
        history: events.flatMap(({ applicationId, ...move }) =>
          applicationId === id ? [move] : [],
        ),
        notes: row.notes,
        nextStep: row.nextStepOn ? { on: row.nextStepOn, label: row.nextStepLabel } : null,
        cv: copy && row.cvRecordedAt ? { ...copy, recordedAt: row.cvRecordedAt } : null,
      };
      const found = jobOf.get(row.jobId ?? 0);
      if (found) {
        const job = toJobRow(found.row, clock.now(), null);
        return [{ ...shared, closedAt: found.closedAt, job, external: null }];
      }
      if (title === null || company === null) return [];
      return [
        {
          ...shared,
          closedAt: row.externalClosedOn ? new Date(`${row.externalClosedOn}T12:00Z`) : null,
          job: null,
          external: { title, company, url: row.externalUrl },
        },
      ];
    });
  };

  const read = async (which: SQL | undefined, order = waitingLongest) =>
    (await readAll(and(isSent, which), order)).filter(isNotSaved);

  const isUnderCap = sql`(select count(*) from ${application} where ${isMine}) < ${APPLICATION_CAPS[actor.role]}`;
  /** A new row at the end of Apply next, as long as there is room for it. */
  const saveNew = (
    what: { jobId: number } | { id: string; external: ExternalJob },
    condition: SQL,
    now: Date,
  ) =>
    insertIf(
      db,
      application,
      {
        ...{ id: "id" in what ? what.id : ids.new(), userId, status: "saved" },
        ...("jobId" in what
          ? { jobId: what.jobId }
          : {
              externalTitle: what.external.title,
              externalCompany: what.external.company,
              externalUrl: what.external.url,
            }),
        sortOrder: sql`(select coalesce(max(${application.sortOrder}), 0) + 1 from ${application} where ${isMine})`,
        ...{ createdAt: now, updatedAt: now },
      },
      sql`${isUnderCap} and ${condition}`,
    );

  /**
   * For `markSent` and `addExternal`. An `external` job comes with the ID that it will have.
   */
  const send = async ({
    target,
    cvId,
    sentOn,
  }: Omit<MarkSent, "target"> & {
    target: MarkSent["target"] | { id: string; external: ExternalJob };
  }): Promise<
    Result<{ id: string }, "not_found" | "invalid_input" | "already_sent" | "cap_reached">
  > => {
    const now = new Date(clock.now());
    if (isTooLate(sentOn, clock.now())) return fail("invalid_input");
    const frozen = cvId === null ? null : await freezeCv(db, userId, cvId, await demandFor(cvId));
    if (frozen && !frozen.ok) return frozen;

    const isTarget = and(
      isMine,
      "id" in target ? eq(application.id, target.id) : eq(application.jobId, target.jobId),
    );
    const isWaiting = and(isTarget, eq(application.status, "saved"));
    // The CV may be deleted between the two batches. Then nothing is written.
    const isCvThere = cvId === null ? sql`1` : isOwnCv(db, userId, cvId);
    const copy =
      frozen &&
      keepCopy(db, {
        ...{ id: ids.new(), userId, frozen: frozen.value, now },
        condition: sql`${some(isWaiting)} and ${isCvThere}`,
      });
    const eventId = ids.new();
    const mayGoIn =
      "jobId" in target ? sql`${jobIsOpen(db, target.jobId)} and ${isCvThere}` : isCvThere;
    const save =
      "jobId" in target
        ? // At the end of the list, which is where "Not sent after all" leaves it.
          saveNew(target, mayGoIn, now).onConflictDoNothing({
            target: [application.userId, application.jobId],
          })
        : "external" in target && saveNew(target, mayGoIn, now);
    const markIt = db
      .update(application)
      .set({
        ...{ status: "applied", statusSince: sentOn, updatedAt: now },
        ...(copy && { cvSnapshotId: copy.id, cvRecordedAt: now }),
      })
      .where(and(isWaiting, isCvThere));
    const isNewlySent = and(
      isTarget,
      eq(application.status, "applied"),
      sql`not exists (select 1 from ${applicationEvent} where ${applicationEvent.applicationId} = ${application.id})`,
    );
    const log = db.insert(applicationEvent).select(
      sql`select ${eventId}, ${application.id}, ${application.userId}, 'applied', ${sentOn}, ${now.getTime()}
          from ${application} where ${isNewlySent}`,
    );
    const find = db
      .select({
        id: application.id,
        event: sql<string | null>`${applicationEvent.id}`.as("event_id"),
      })
      .from(application)
      .leftJoin(applicationEvent, eq(applicationEvent.id, eventId))
      .where(isTarget);
    const isNew = "jobId" in target || "external" in target;
    const room = db
      .select({ mayGoIn: isNew ? sql<number>`${mayGoIn}` : sql<number>`0` })
      .from(sql`(select 1)`);
    const results = await db.batch([
      room,
      ...(save ? [save] : []),
      ...(copy ? [copy.insert] : []),
      markIt,
      log,
      find,
    ]);
    const [known] = results[0];
    const [found] = results.at(-1) as Awaited<typeof find>;
    if (found?.event) return ok({ id: found.id });
    if (found) return fail("already_sent");
    return fail(known?.mayGoIn ? "cap_reached" : "not_found");
  };

  return {
    /**
     * The ones still going on, those with a next step first and then the longest wait, or the finished
     * ones, the latest first. `counts` is of both.
     */
    list: async ({
      view,
    }: {
      view: ListView;
    }): Promise<
      Result<{ sent: SentApplication[]; counts: Record<ListView, number> }, "not_found">
    > => {
      if (!mayManage) return fail("not_found");
      const isActive = inArray(application.status, [...ACTIVE]);
      const isFinished = inArray(application.status, [...FINISHED]);
      const [sent, active, finished] = await Promise.all([
        view === "active" ? read(isActive) : read(isFinished, latest),
        db.$count(application, and(isMine, isActive)),
        db.$count(application, and(isMine, isFinished)),
      ]);
      return ok({ sent, counts: { active, finished } });
    },

    /** One that was sent, or a saved job. */
    get: async ({ id }: { id: string }): Promise<Result<Application, "not_found">> => {
      if (!mayManage) return fail("not_found");
      const [found] = await readAll(eq(application.id, id));
      return found ? ok(found) : fail("not_found");
    },

    /** An application with the whole copy of the CV that was sent, when one was recorded. */
    sentCv: async ({
      id,
    }: {
      id: string;
    }): Promise<Result<{ application: SentApplication; cv: SentCv }, "not_found">> => {
      if (!mayManage) return fail("not_found");
      const which = eq(application.id, id);
      const [[found], cv] = await Promise.all([
        read(which),
        readCopy(
          db,
          userId,
          sql`(${db.select({ id: application.cvSnapshotId }).from(application).where(and(isSent, which))})`,
        ),
      ]);
      return found && cv ? ok({ application: found, cv }) : fail("not_found");
    },

    /**
     * Records that the user applied, and keeps a copy of the CV as it is now. `target` is a saved job, or
     * one of ours that may not be saved yet: that one counts towards the cap. Either all of it is
     * written or nothing is.
     */
    markSent: async (sent: MarkSent) => (mayManage ? send(sent) : fail("not_found")),

    /** A job from somewhere else: at the end of Apply next, or sent already. */
    addExternal: async ({
      sent,
      ...external
    }: NewExternal): Promise<
      Result<{ id: string }, "not_found" | "invalid_input" | "already_sent" | "cap_reached">
    > => {
      if (!mayManage) return fail("not_found");
      const id = ids.new();
      if (sent) return send({ target: { id, external }, ...sent });
      const { meta } = await saveNew({ id, external }, sql`1`, new Date(clock.now()));
      return meta.changes === 1 ? ok({ id }) : fail("cap_reached");
    },

    /** Describes an external job anew, saved or sent. One of ours can't be changed. */
    updateExternal: async ({
      id,
      title,
      company,
      url,
    }: ExternalChanges): Promise<Result<void, "not_found">> => {
      if (!mayManage) return fail("not_found");
      const { meta } = await db
        .update(application)
        .set({
          ...{ externalTitle: title, externalCompany: company, externalUrl: url },
          updatedAt: new Date(clock.now()),
        })
        .where(and(isMine, eq(application.id, id), isNull(application.jobId)));
      return meta.changes === 1 ? ok(undefined) : fail("not_found");
    },

    /**
     * "Not sent after all": back to its place in Apply next, as long as being sent is all that happened.
     * The copy of the CV goes, unless another application uses it.
     */
    undoSent: async ({ id }: { id: string }): Promise<Result<void, "not_found">> => {
      if (!mayManage) return fail("not_found");
      const isIt = eq(application.id, id);
      const events = db.$count(
        applicationEvent,
        eq(applicationEvent.applicationId, application.id),
      );
      const [undone] = await db.batch([
        db
          .update(application)
          .set({
            ...{ status: "saved", statusSince: null, cvSnapshotId: null, cvRecordedAt: null },
            updatedAt: new Date(clock.now()),
          })
          .where(and(isMine, isIt, eq(application.status, "applied"), sql`${events} = 1`)),
        db
          .delete(applicationEvent)
          .where(and(eq(applicationEvent.applicationId, id), some(and(isSaved, isIt)))),
        releaseUnusedCopies(db, userId),
      ]);
      return undone.meta.changes === 1 ? ok(undefined) : fail("not_found");
    },

    /**
     * Records another CV as the one that was sent, or none. The copy is of the CV as it is now, and the
     * one before goes, unless another application uses it. Days and state stay.
     */
    changeSentCv: async ({
      id,
      cvId,
    }: ChangeSentCv): Promise<Result<void, "not_found" | "invalid_input">> => {
      if (!mayManage) return fail("not_found");
      const isIt = and(isSent, eq(application.id, id));
      const frozen = cvId === null ? null : await freezeCv(db, userId, cvId, await demandFor(cvId));
      if (frozen && !frozen.ok) return frozen;
      const now = new Date(clock.now());
      // The CV may be deleted between the two batches. Then nothing is written.
      const isCvThere = cvId === null ? sql`1` : isOwnCv(db, userId, cvId);
      const copy =
        frozen &&
        keepCopy(db, {
          ...{ id: ids.new(), userId, frozen: frozen.value, now },
          condition: sql`${some(isIt)} and ${isCvThere}`,
        });
      const change = db
        .update(application)
        .set({
          cvSnapshotId: copy?.id ?? null,
          cvRecordedAt: copy ? now : null,
          updatedAt: now,
        })
        .where(and(isIt, isCvThere));
      const release = releaseUnusedCopies(db, userId);
      const changed = copy
        ? (await db.batch([copy.insert, change, release]))[1]
        : (await db.batch([change, release]))[0];
      return changed.meta.changes === 1 ? ok(undefined) : fail("not_found");
    },

    /** Only their author ever reads them. The last ones saved win. */
    setNotes: async ({ id, notes }: ChangeNotes): Promise<Result<void, "not_found">> => {
      if (!mayManage) return fail("not_found");
      const { meta } = await db
        .update(application)
        // Only spaces are nothing to ask about before it is removed.
        .set({ notes: notes.trim() === "" ? null : notes, updatedAt: new Date(clock.now()) })
        .where(and(isMine, eq(application.id, id)));
      return meta.changes === 1 ? ok(undefined) : fail("not_found");
    },

    /** For good, with its history, its notes and the copy of the CV. A saved job is removed with `unsave`. */
    delete: async ({ id }: { id: string }): Promise<Result<void, "not_found">> => {
      if (!mayManage) return fail("not_found");
      const [gone] = await db.batch([
        db.delete(application).where(and(isSent, eq(application.id, id))),
        releaseUnusedCopies(db, userId),
      ]);
      return gone.meta.changes > 0 ? ok(undefined) : fail("not_found");
    },
  };
};
