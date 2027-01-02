import type { Db } from "@jobdash/db/client";
import { application, applicationEvent } from "@jobdash/db/schema/application";
import { and, asc, eq, exists, ne, notInArray, sql, type SQL } from "drizzle-orm";
import { can, type Actor } from "../access/index";
import type { Deps } from "../create-core";
import { fail, ok, type Result } from "../result";
import { MAX_MOVES } from "./limits";
import type { ChangeNextStep, EditHistory, MoveOn, NextStep, UndoMove } from "./schemas";
import { FINISHED, isTooLate, type Move } from "./sent";

/** What is stored as its history now, written like `written`. */
const historyOf = (id: string) =>
  sql`(select json_group_array(json_array(status, happened_on)) from (
    select ${applicationEvent.status} as status, ${applicationEvent.happenedOn} as happened_on
    from ${applicationEvent} where ${applicationEvent.applicationId} = ${id}
    order by ${applicationEvent.createdAt}, ${applicationEvent.id}))`;
const written = (moves: Move[]) => JSON.stringify(moves.map(({ status, on }) => [status, on]));

/** The newest event but `skip`. */
const newest = (id: string, column: "status" | "happened_on" | "id", skip: number) =>
  sql`(select ${sql.raw(column)} from ${applicationEvent} where application_id = ${id}
    order by created_at desc, id desc limit 1 offset ${skip})`;

const hasEvent = (db: Db, id: string) =>
  exists(
    db
      .select({ id: applicationEvent.id })
      .from(applicationEvent)
      .where(eq(applicationEvent.id, id)),
  );

/**
 * What happens to an application after it was sent. Each write compares the whole history that the user
 * was looking at, because a state can come back: a tab from before changes nothing (ADR 0029).
 */
export const createMoves = ({ db, clock, ids }: Deps, actor: Actor) => {
  const mayManage = can(actor.role, "application:manage");
  const isMine = eq(application.userId, actor.userId);
  const isSent = and(isMine, ne(application.status, "saved"));
  const some = (where: SQL | undefined) =>
    exists(db.select({ id: application.id }).from(application).where(where));
  const nextStepNow = (where: SQL | undefined) =>
    db
      .select({ on: application.nextStepOn, label: application.nextStepLabel })
      .from(application)
      .where(where);
  const toNextStep = (row: { on: string | null; label: string | null } | undefined) =>
    row?.on ? { on: row.on, label: row.label } : null;
  const isFinished = (status: string) => FINISHED.some((one) => one === status);

  /** Why nothing was written: it isn't theirs, or it isn't as they saw it any more. */
  const whyNot = async (id: string) =>
    (await db.$count(application, and(isMine, eq(application.id, id)))) > 0
      ? fail("changed")
      : fail("not_found");

  return {
    /** To another state. A finished one clears the next step, which comes back as `cleared`, for Undo. */
    move: async ({
      id,
      seen,
      to,
      on,
    }: MoveOn): Promise<
      Result<
        { eventId: string; cleared: NextStep | null },
        "not_found" | "changed" | "invalid_input" | "too_many_moves"
      >
    > => {
      if (!mayManage) return fail("not_found");
      const last = seen.at(-1);
      if (!last || last.status === to || on < last.on || isTooLate(on, clock.now()))
        return fail("invalid_input");
      if (seen.length >= MAX_MOVES) return fail("too_many_moves");
      const eventId = ids.new();
      const now = clock.now();
      const isIt = and(isSent, eq(application.id, id));
      const wentIn = hasEvent(db, eventId);
      const [, [before], moved] = await db.batch([
        db.insert(applicationEvent).select(
          // After the last one, also if the clock has gone back since.
          sql`select ${eventId}, ${application.id}, ${application.userId}, ${to}, ${on},
            max(${now}, (select max(created_at) + 1 from ${applicationEvent} where application_id = ${id}))
            from ${application} where ${isIt} and ${historyOf(id)} = ${written(seen)}`,
        ),
        nextStepNow(and(isIt, wentIn)),
        db
          .update(application)
          .set({
            ...{ status: to, statusSince: on, updatedAt: new Date(now) },
            ...(isFinished(to) && { nextStepOn: null, nextStepLabel: null }),
          })
          .where(and(isIt, wentIn)),
      ]);
      if (moved.meta.changes !== 1) return whyNot(id);
      return ok({ eventId, cleared: isFinished(to) ? toNextStep(before) : null });
    },

    /** As if the last move had never been made. `cleared` is what `move` gave back. */
    undoMove: async ({
      id,
      eventId,
      cleared,
    }: UndoMove): Promise<Result<void, "not_found" | "changed">> => {
      if (!mayManage) return fail("not_found");
      // The first "sent" has nothing before it, so it is never undone here.
      const isLast = sql`${newest(id, "id", 0)} = ${eventId} and ${newest(id, "id", 1)} is not null`;
      const previous = newest(id, "status", 1);
      const unlessFinished = (value: SQL | string | null) =>
        sql`case when ${previous} in ('rejected', 'withdrawn') then null else ${value} end`;
      const isIt = and(isSent, eq(application.id, id));
      const [undone] = await db.batch([
        db
          .update(application)
          .set({
            status: previous,
            statusSince: newest(id, "happened_on", 1),
            nextStepOn: unlessFinished(cleared ? cleared.on : sql`${application.nextStepOn}`),
            nextStepLabel: unlessFinished(
              cleared ? cleared.label : sql`${application.nextStepLabel}`,
            ),
            updatedAt: new Date(clock.now()),
          })
          .where(and(isIt, isLast)),
        // The events haven't changed yet, so it is the same question with the same answer.
        db
          .delete(applicationEvent)
          .where(and(eq(applicationEvent.id, eventId), isLast, some(isIt))),
      ]);
      return undone.meta.changes === 1 ? ok(undefined) : whyNot(id);
    },

    /** Puts right the days of the first moves, one each, and takes away those after them. */
    editHistory: async ({
      id,
      seen,
      days,
    }: EditHistory): Promise<Result<void, "not_found" | "changed" | "invalid_input">> => {
      if (!mayManage) return fail("not_found");
      const isOutOfOrder = days.some((day, index) => day < (days[index - 1] ?? ""));
      if (days.length > seen.length || isOutOfOrder || isTooLate(days.at(-1) ?? "", clock.now()))
        return fail("invalid_input");
      const isIt = and(isSent, eq(application.id, id));
      const stored = await db
        .select({ status: applicationEvent.status, createdAt: applicationEvent.createdAt })
        .from(applicationEvent)
        .where(and(eq(applicationEvent.applicationId, id), some(isIt)))
        .orderBy(asc(applicationEvent.createdAt), asc(applicationEvent.id));
      const kept = stored.slice(0, days.length).map(({ status, createdAt }, index) => ({
        ...{ id: ids.new(), status, createdAt },
        on: days[index] ?? "",
      }));
      const last = kept.at(-1);
      if (!last || kept.length < days.length) return whyNot(id);
      const values = kept.map(({ id, status, on, createdAt }) => [
        ...[id, status, on],
        createdAt.getTime(),
      ]);
      const [, , edited] = await db.batch([
        db
          .delete(applicationEvent)
          .where(
            and(
              eq(applicationEvent.applicationId, id),
              some(isIt),
              sql`${historyOf(id)} = ${written(seen)}`,
            ),
          ),
        // One that was sent always has events, so none are left only if they just went.
        db.insert(applicationEvent).select(
          sql`select value ->> 0, ${application.id}, ${application.userId}, value ->> 1, value ->> 2, value ->> 3
            from ${application}, json_each(${JSON.stringify(values)})
            where ${isIt} and ${newest(id, "id", 0)} is null`,
        ),
        db
          .update(application)
          .set({
            ...{ status: last.status, statusSince: last.on, updatedAt: new Date(clock.now()) },
            ...(isFinished(last.status) && { nextStepOn: null, nextStepLabel: null }),
          })
          .where(and(isIt, hasEvent(db, last.id))),
      ]);
      return edited.meta.changes === 1 ? ok(undefined) : whyNot(id);
    },

    /** Plans the next step, or with null clears it. `previous` is for Undo. A finished one has none. */
    setNextStep: async ({
      id,
      nextStep,
    }: ChangeNextStep): Promise<
      Result<{ previous: NextStep | null }, "not_found" | "changed">
    > => {
      if (!mayManage) return fail("not_found");
      const isIt = and(
        isMine,
        eq(application.id, id),
        notInArray(application.status, [...FINISHED]),
      );
      const [[before], set] = await db.batch([
        nextStepNow(isIt),
        db
          .update(application)
          .set({
            ...{ nextStepOn: nextStep?.on ?? null, nextStepLabel: nextStep?.label ?? null },
            updatedAt: new Date(clock.now()),
          })
          .where(isIt),
      ]);
      return set.meta.changes === 1 ? ok({ previous: toNextStep(before) }) : whyNot(id);
    },
  };
};
