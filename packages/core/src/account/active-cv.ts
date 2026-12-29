import type { Db } from "@jobdash/db/client";
import { userPref } from "@jobdash/db/schema/account";
import { and, eq, isNull, sql, type SQL } from "drizzle-orm";
import { insertIf } from "../insert-capped";
import { DEFAULT_SCOPE } from "./scope";

/** The id of a user's active CV, as a subquery. */
export const activeCvIdOf = (userId: string) =>
  sql<
    string | null
  >`(select ${userPref.activeCvId} from ${userPref} where ${userPref.userId} = ${userId})`;

type Activation = {
  userId: string;
  cvId: string;
  /** Whether that CV is there and theirs. `core/cv` knows, and it joins this to its own batch. */
  condition: SQL;
  now: Date;
};

const START_SCOPE = { scopeRemote: DEFAULT_SCOPE.remote, scopeItaly: DEFAULT_SCOPE.italy };

const activation = (
  db: Db,
  { userId, cvId, condition, now }: Activation,
  { alsoSet, setWhere }: { alsoSet?: typeof START_SCOPE; setWhere?: SQL } = {},
) => {
  const active = { activeCvId: cvId, updatedAt: now };
  return insertIf(
    db,
    userPref,
    { userId, ...START_SCOPE, ...active },
    condition,
  ).onConflictDoUpdate({
    target: userPref.userId,
    set: { ...alsoSet, ...active },
    ...(setWhere && { setWhere }),
  });
};

export const activateCv = (db: Db, values: Activation) => activation(db, values);

/** For a new CV: only the first one becomes active by itself (ADR 0026). */
export const activateIfNone = (db: Db, values: Activation) =>
  activation(db, values, { setWhere: isNull(userPref.activeCvId) });

/** For a guest's demo data: that CV, and the settings everyone starts with. */
export const startPreferences = (db: Db, values: Activation) =>
  activation(db, values, { alsoSet: START_SCOPE });

/** Before a CV is deleted. The successor is a subquery, null when none is left. */
export const handOverActiveCv = (
  db: Db,
  { userId, cvId, successor, now }: { userId: string; cvId: string; successor: SQL; now: Date },
) =>
  db
    .update(userPref)
    .set({ activeCvId: successor, updatedAt: now })
    .where(and(eq(userPref.userId, userId), eq(userPref.activeCvId, cvId)));
