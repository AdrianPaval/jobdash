import { application } from "@jobdash/db/schema/application";
import { and, asc, eq, exists, inArray, isNotNull, isNull, ne, or, sql } from "drizzle-orm";
import { can, type Actor } from "../access/index";
import type { Deps } from "../create-core";
import type { CvProfile } from "../cv/profile";
import { inList } from "../in-list";
import { insertIf } from "../insert-capped";
import { jobExists, jobIsOpen, jobRowsOf } from "../jobs/by-id";
import { toJobRow, type JobRow } from "../jobs/job-row";
import type { JobList } from "../jobs/index";
import { fail, ok, type Result } from "../result";
import { sharesOf } from "../scoring/match";
import { APPLICATION_CAPS } from "./limits";
import { createMoves } from "./moves";
import type { RemoveJob, SaveJob } from "./schemas";
import { createSentApplications, type SentStatus } from "./sent";

/** A saved job: one of ours, or an external one that the user described. */
export type ApplyNextRow = {
  id: string;
  savedAt: Date;
  /** Null while it is listed. An external job's is only right to the day. */
  closedAt: Date | null;
} & (
  | { job: JobRow; external: null }
  | { job: null; external: { title: string; company: string; url: string | null } }
);
export type ApplyNext = {
  /** The jobs to apply to, in the user's order. */
  waiting: ApplyNextRow[];
  /** Those no longer listed. */
  gone: ApplyNextRow[];
  /** The CV they are matched against. */
  cv: JobList["cv"];
};
export type SavedJobs = {
  /** How many jobs wait in the list. */
  count: number;
  /** How many applications this user may keep. */
  cap: number;
  /** Every saved job that is one of ours. Its place in the list is null once it isn't listed. */
  jobs: { id: string; jobId: number; savedAt: Date; position: number | null }[];
  /** The ones of ours that were sent, where each stands and since which day. */
  sent: { id: string; jobId: number; status: SentStatus; since: string }[];
};
/** What `save` needs to put a removed job back. */
export type UndoRemove = SaveJob;

export const createApplications = (
  deps: Deps,
  actor: Actor,
  activeProfile: () => Promise<CvProfile | null>,
) => {
  const { db, clock, ids } = deps;
  const { userId } = actor;
  const mayManage = can(actor.role, "application:manage");
  const isMine = eq(application.userId, userId);
  const isSaved = and(isMine, eq(application.status, "saved"));
  const inOrder = [
    asc(isNull(application.sortOrder)),
    asc(application.sortOrder),
    asc(application.createdAt),
    asc(application.id),
  ];
  const savedJobIds = db
    .select({ jobId: application.jobId })
    .from(application)
    .where(and(isSaved, isNotNull(application.jobId)));
  /** In the numbered list: still listed, as far as we know. */
  const isListed = or(
    jobIsOpen(db, application.jobId),
    and(isNull(application.jobId), isNull(application.externalClosedOn)),
  );

  /** These jobs share out the places they already have, in this order. All the others stay put. */
  const putInOrder = async (wanted: string[]) => {
    const places = db
      .select({
        id: application.id,
        rank: sql<number>`row_number() over (order by asked.key)`.as("rank"),
      })
      .from(application)
      .innerJoin(
        sql`json_each(${JSON.stringify([...new Set(wanted)])}) as asked`,
        sql`asked.value = ${application.id}`,
      )
      .where(isSaved)
      .as("places");
    const slots = db
      .select({
        slot: sql<number>`${application.sortOrder}`.as("slot"),
        rank: sql<number>`row_number() over (order by ${application.sortOrder}, ${application.createdAt}, ${application.id})`.as(
          "slot_rank",
        ),
      })
      .from(application)
      .where(and(isSaved, inArray(application.id, inList(wanted))))
      .as("slots");
    const { meta } = await db
      .update(application)
      .set({ sortOrder: sql`${slots.slot}`, updatedAt: new Date(clock.now()) })
      .from(places)
      .innerJoin(slots, eq(slots.rank, places.rank))
      .where(eq(application.id, places.id));
    return meta.changes > 0;
  };

  return {
    ...createSentApplications(deps, actor),
    ...createMoves(deps, actor),

    /** The jobs this user means to apply to, and those that have gone since they were saved. */
    applyNext: async (): Promise<Result<ApplyNext, "not_found">> => {
      if (!mayManage) return fail("not_found");
      const [[rows, jobs], profile] = await Promise.all([
        db.batch([
          db
            .select()
            .from(application)
            .where(isSaved)
            .orderBy(...inOrder),
          jobRowsOf(db, savedJobIds),
        ]),
        activeProfile(),
      ]);
      const jobOf = new Map(jobs.map((found) => [found.row.id, found]));
      const all = rows.flatMap((row): ApplyNextRow[] => {
        const { id, createdAt: savedAt, jobId, externalTitle, externalCompany } = row;
        const found = jobId === null ? undefined : jobOf.get(jobId);
        if (found)
          return [
            {
              id,
              savedAt,
              closedAt: found.closedAt,
              job: toJobRow(found.row, clock.now(), profile),
              external: null,
            },
          ];
        if (externalTitle === null || externalCompany === null) return [];
        return [
          {
            id,
            savedAt,
            closedAt: row.externalClosedOn ? new Date(`${row.externalClosedOn}T12:00Z`) : null,
            job: null,
            external: { title: externalTitle, company: externalCompany, url: row.externalUrl },
          },
        ];
      });
      return ok({
        waiting: all.filter(({ closedAt }) => closedAt === null),
        gone: all.filter(({ closedAt }) => closedAt !== null),
        cv: profile && {
          id: profile.cvId,
          name: profile.name,
          skillCount: profile.skills.length,
        },
      });
    },

    /** What every page shows of the jobs: how many wait, which place each has, and which were sent. */
    saved: async (): Promise<Result<SavedJobs, "not_found">> => {
      if (!mayManage) return fail("not_found");
      const rows = await db
        .select({
          id: application.id,
          jobId: application.jobId,
          savedAt: application.createdAt,
          status: application.status,
          since: application.statusSince,
          isListed: sql<number>`${isListed}`.mapWith(Boolean),
        })
        .from(application)
        .where(isMine)
        .orderBy(...inOrder);
      let count = 0;
      const jobs: SavedJobs["jobs"] = [];
      const sent: SavedJobs["sent"] = [];
      for (const { id, jobId, savedAt, status, since, isListed: isWaiting } of rows) {
        const position = status === "saved" && isWaiting ? ++count : null;
        if (jobId === null) continue;
        if (status === "saved") jobs.push({ id, jobId, savedAt, position });
        else if (since !== null) sent.push({ id, jobId, status, since });
      }
      return ok({ count, cap: APPLICATION_CAPS[actor.role], jobs, sent });
    },

    /** Puts a job at the end of the list, or with `undo` back where it was. Twice is once. */
    save: async ({
      jobId,
      undo,
    }: SaveJob): Promise<Result<{ id: string }, "not_found" | "cap_reached">> => {
      if (!mayManage) return fail("not_found");
      const id = ids.new();
      const now = new Date(clock.now());
      // Only Undo may bring a closed job back: it was in the list a moment ago.
      const mayBeSaved = undo ? jobExists(db, jobId) : jobIsOpen(db, jobId);
      const isUnderCap = sql`(select count(*) from ${application} where ${isMine}) < ${APPLICATION_CAPS[actor.role]}`;
      const last = sql`(select coalesce(max(${application.sortOrder}), 0) + 1 from ${application} where ${isMine})`;
      const row = {
        id,
        userId,
        jobId,
        status: "saved",
        sortOrder: undo?.sortOrder ?? last,
        createdAt: undo && undo.savedAt < now ? undo.savedAt : now,
        updatedAt: now,
      };
      const isAt = (sortOrder: number) =>
        and(isMine, ne(application.id, id), eq(application.sortOrder, sortOrder));
      const wentIn = db
        .select({ id: application.id })
        .from(application)
        .where(eq(application.id, id));
      const [, , [saved], [known]] = await db.batch([
        // One statement counts and writes, so saves that arrive at once can't pass the cap.
        insertIf(db, application, row, sql`${isUnderCap} and ${mayBeSaved}`).onConflictDoNothing({
          target: [application.userId, application.jobId],
        }),
        // Its old place may have been taken since. Then all from there on make room.
        db
          .update(application)
          .set({ sortOrder: sql`${application.sortOrder} + 1` })
          .where(
            and(
              isMine,
              ne(application.id, id),
              sql`${application.sortOrder} >= ${undo?.sortOrder ?? null}`,
              exists(wentIn),
              exists(
                db
                  .select({ id: application.id })
                  .from(application)
                  .where(isAt(undo?.sortOrder ?? 0)),
              ),
            ),
          ),
        db
          .select({ id: application.id })
          .from(application)
          .where(and(isMine, eq(application.jobId, jobId))),
        db.select({ mayBeSaved: sql<number>`${mayBeSaved}` }).from(sql`(select 1)`),
      ]);
      if (saved) return ok(saved);
      return fail(known?.mayBeSaved ? "cap_reached" : "not_found");
    },

    /**
     * Gives back what `save` needs to undo it. Null when it is gone for good: an external job, or one
     * with notes or a next step, which goes only if the user was asked.
     */
    unsave: async ({
      id,
      isAsked = false,
    }: RemoveJob): Promise<Result<UndoRemove | null, "not_found" | "has_notes">> => {
      if (!mayManage) return fail("not_found");
      const isIt = and(isSaved, eq(application.id, id));
      const isBare = and(isNull(application.notes), isNull(application.nextStepOn));
      const [gone] = await db
        .delete(application)
        .where(isAsked ? isIt : and(isIt, isBare))
        .returning();
      if (!gone) return fail((await db.$count(application, isIt)) > 0 ? "has_notes" : "not_found");
      const { jobId, sortOrder, createdAt: savedAt } = gone;
      if (jobId === null || gone.notes !== null || gone.nextStepOn !== null) return ok(null);
      return ok({ jobId, ...(sortOrder !== null && { undo: { sortOrder, savedAt } }) });
    },

    /** Puts these jobs in this order. It says how things should be, so sending it twice is safe. */
    reorder: async ({ ids: wanted }: { ids: string[] }): Promise<Result<void, "not_found">> => {
      if (!mayManage) return fail("not_found");
      return (await putInOrder(wanted)) ? ok(undefined) : fail("not_found");
    },

    /** Sorts the list once, the best match first. `previous` is the order to go back to. */
    resortByMatch: async (): Promise<Result<{ previous: string[] }, "not_found" | "no_match">> => {
      if (!mayManage) return fail("not_found");
      const profile = await activeProfile();
      if (!profile || profile.skills.length === 0) return fail("no_match");
      const [waiting, shares] = await db.batch([
        db
          .select({ id: application.id, jobId: application.jobId })
          .from(application)
          .where(and(isSaved, isListed))
          .orderBy(...inOrder),
        sharesOf(db, profile, savedJobIds),
      ]);
      const previous = waiting.map(({ id }) => id);
      if (previous.length === 0) return ok({ previous });
      const shareOf = new Map(shares.map(({ jobId, share }) => [jobId, share]));
      const scored = waiting.map(({ id, jobId }) => ({
        id,
        // Without a match it goes last. `sort` is stable, so equals keep the user's order.
        share: (jobId === null ? null : shareOf.get(jobId)) ?? -1,
      }));
      await putInOrder(scored.sort((a, b) => b.share - a.share).map(({ id }) => id));
      return ok({ previous });
    },
  };
};
