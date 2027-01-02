import type { Db } from "@jobdash/db/client";
import { application, applicationEvent } from "@jobdash/db/schema/application";
import type { SQL } from "drizzle-orm";
import { insertIf } from "../insert-capped";
import type { NextStep } from "./schemas";
import type { Move } from "./sent";

/** An application that was sent, to a job from the catalog or an external one. */
export type SeededApplication = {
  id: string;
  /** In the order they happened: the first is "applied". */
  moves: [Move & { id: string }, ...(Move & { id: string })[]];
  /** The ID of the copy of the CV that was sent. */
  copyId: SQL;
  nextStep: NextStep | null;
  notes: string | null;
} & ({ jobId: number } | { external: { title: string; company: string } });

/**
 * For `core/sandbox`'s batch, after the copies of the CVs: applications with their history. They look
 * as if each had been noted on the day it was sent. `firstPlace` is where they would stand in Apply next.
 */
export const insertSeededApplications = (
  db: Db,
  {
    userId,
    applications,
    firstPlace,
    condition,
    now,
  }: {
    userId: string;
    applications: SeededApplication[];
    firstPlace: number;
    condition: SQL;
    now: Date;
  },
) =>
  applications.flatMap(({ id, moves, copyId, nextStep, notes, ...what }, index) => {
    const last = moves.at(-1) ?? moves[0];
    const sentAt = new Date(Math.min(Date.parse(`${moves[0].on}T09:00Z`), now.getTime()));
    return [
      insertIf(
        db,
        application,
        {
          ...{ id, userId, status: last.status, statusSince: last.on, notes },
          ...("jobId" in what
            ? { jobId: what.jobId }
            : { externalTitle: what.external.title, externalCompany: what.external.company }),
          ...{ cvSnapshotId: copyId, cvRecordedAt: sentAt },
          ...{ nextStepOn: nextStep?.on, nextStepLabel: nextStep?.label },
          ...{ sortOrder: firstPlace + index, createdAt: sentAt, updatedAt: now },
        },
        condition,
      ),
      ...moves.map((move, order) =>
        insertIf(
          db,
          applicationEvent,
          {
            ...{ id: move.id, applicationId: id, userId, status: move.status, happenedOn: move.on },
            // The latest event is the one created last.
            createdAt: new Date(now.getTime() + order),
          },
          condition,
        ),
      ),
    ];
  });
