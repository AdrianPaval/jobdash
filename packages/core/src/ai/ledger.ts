import type { Db } from "@jobdash/db/client";
import { aiUsage } from "@jobdash/db/schema/ai";
import { and, desc, eq, gte, sql, type SQL } from "drizzle-orm";
import type { Actor } from "../access/index";
import type { Deps } from "../create-core";
import { insertIf } from "../insert-capped";
import { fail, ok, type Result } from "../result";
import { AI_MODELS, costOf, type AiModel, type Tokens } from "./models";
import type { AiCaps } from "./schemas";
import { readAiSettings } from "./settings";

const DAY_MS = 24 * 60 * 60_000;
const MICROS = 1_000_000;

/** The task that has a daily budget of its own (ADR 0017). */
export const EXTRACTION_TASK = "skills.extract";

/** Why no call may be made. Each has its own message for the user (ADR 0027). */
export type Refusal = "ai_off" | "day_cap" | "month_cap" | "guest_pool" | "global_cap" | "task_cap";

export type Payer = "system" | Pick<Actor, "userId" | "role">;

/** What a row takes from the limits: its real cost once that is known, and until then the most it can be. */
const COST = sql`case ${aiUsage.status} when 'settled' then ${aiUsage.actualCostMicros} when 'reserved' then ${aiUsage.estCostMicros} else 0 end`;
const spentWhere = (where: SQL | undefined) =>
  sql<number>`(select coalesce(sum(${COST}), 0) from ${aiUsage} where ${where})`;

/** When the periods of the limits began. Days and months are in UTC, as at the providers. */
function periods(now: number) {
  const today = new Date(now);
  return {
    day: new Date(Math.floor(now / DAY_MS) * DAY_MS),
    month: new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)),
    last30Days: new Date(now - 30 * DAY_MS),
  };
}
const since = (start: Date) => gte(aiUsage.createdAt, start);

type Limit = { code: Refusal; spent: SQL<number>; cap: number };

/** Every limit that a call counts against. The widest comes last, so that a user reads about their own first. */
function limitsOf(payer: Payer, task: string, caps: AiCaps, now: number): Limit[] {
  const { day, month, last30Days } = periods(now);
  const limits: Limit[] = [];
  const add = (code: Refusal, where: SQL | undefined, dollars: number) =>
    limits.push({ code, spent: spentWhere(where), cap: Math.round(dollars * MICROS) });
  if (task === EXTRACTION_TASK)
    add("task_cap", and(eq(aiUsage.task, task), since(day)), caps.extractionDay);
  if (payer !== "system" && payer.role !== "admin") {
    const isGuest = payer.role === "user";
    const own = eq(aiUsage.userId, payer.userId);
    add("day_cap", and(own, since(day)), isGuest ? caps.guestDay : caps.memberDay);
    add("month_cap", and(own, since(last30Days)), isGuest ? caps.guestMonth : caps.memberMonth);
    if (isGuest) add("guest_pool", and(eq(aiUsage.payer, "user"), since(month)), caps.guestPool);
  }
  add("global_cap", since(month), caps.globalMonth);
  return limits;
}

/**
 * Sets money aside before a call, if that fits under every limit. The statement that writes the row also
 * checks them, so calls at the same time can't pass one together. `isNew` is false when the row was there
 * already: then the call may have been made.
 */
export async function reserve(
  { db, clock }: Pick<Deps, "db" | "clock">,
  entry: { id: string; payer: Payer; task: string; model: AiModel; costMicros: number },
): Promise<Result<{ isNew: boolean }, Refusal>> {
  const { id, payer, task, model, costMicros } = entry;
  const { isOn, caps } = await readAiSettings(db);
  if (!isOn) return fail("ai_off");
  const now = clock.now();
  const limits = limitsOf(payer, task, caps, now);
  const row = {
    ...{ id, task, model, status: "reserved", estCostMicros: costMicros },
    userId: payer === "system" ? null : payer.userId,
    payer: payer === "system" ? payer : payer.role,
    provider: AI_MODELS[model].provider,
    createdAt: new Date(now),
  };
  const fits = sql.join(
    limits.map(({ spent, cap }) => sql`${spent} + ${costMicros} <= ${cap}`),
    sql` and `,
  );
  // Each sum is named: D1 joins columns with the same text, and two limits differ only in a date.
  const [inserted, [found], [spent]] = await db.batch([
    insertIf(db, aiUsage, row, fits).onConflictDoNothing(),
    db.select({ id: aiUsage.id }).from(aiUsage).where(eq(aiUsage.id, id)),
    db
      .select(Object.fromEntries(limits.map(({ code, spent }) => [code, spent.as(code)])))
      .from(sql`(select 1)`),
  ]);
  if (found) return ok({ isNew: inserted.meta.changes === 1 });
  const full = limits.find(({ code, cap }) => Number(spent?.[code] ?? 0) + costMicros > cap);
  return fail(full?.code ?? "global_cap");
}

const isReserved = (id: string) => and(eq(aiUsage.id, id), eq(aiUsage.status, "reserved"));

/**
 * Puts the real cost in place of the reserved one, once. Without `tokens` the cost isn't known, and the
 * whole reservation counts as spent.
 */
export const settle = (
  { db, clock }: Pick<Deps, "db" | "clock">,
  id: string,
  used: { model: AiModel; tokens: Tokens; isBatch?: boolean } | null,
) =>
  db
    .update(aiUsage)
    .set({
      status: "settled",
      settledAt: new Date(clock.now()),
      actualCostMicros: used
        ? costOf(used.model, used.tokens, used.isBatch)
        : sql`${aiUsage.estCostMicros}`,
      ...(used && { inputTokens: used.tokens.input, outputTokens: used.tokens.output }),
    })
    .where(isReserved(id));

/** Gives the money back: the call was never made, or the provider refused it and bills nothing. */
export const release = ({ db, clock }: Pick<Deps, "db" | "clock">, id: string) =>
  db
    .update(aiUsage)
    .set({ status: "released", settledAt: new Date(clock.now()) })
    .where(isReserved(id));

/** What was spent or set aside, in US dollars. */
export type AiSpending = { month: number; extractionDay: number; guestPool: number };

/** How far the limits that everybody shares are used up. */
export async function readSpending(db: Db, now: number): Promise<AiSpending> {
  const { day, month } = periods(now);
  const [found] = await db
    .select({
      month: spentWhere(since(month)),
      extractionDay: spentWhere(and(eq(aiUsage.task, EXTRACTION_TASK), since(day))),
      guestPool: spentWhere(and(eq(aiUsage.payer, "user"), since(month))),
    })
    .from(sql`(select 1)`);
  return {
    month: (found?.month ?? 0) / MICROS,
    extractionDay: (found?.extractionDay ?? 0) / MICROS,
    guestPool: (found?.guestPool ?? 0) / MICROS,
  };
}

/** What a user spent, in US dollars: today and over the last 30 days. */
export type UserSpending = { day: number; month: number };

/** For the owner's user list. A user who never used AI isn't in it. */
export async function spendingByUser(db: Db, now: number): Promise<Map<string, UserSpending>> {
  const { day, last30Days } = periods(now);
  const rows = await db
    .select({
      userId: aiUsage.userId,
      day: sql<number>`sum(case when ${aiUsage.createdAt} >= ${day.getTime()} then ${COST} else 0 end)`,
      month: sql<number>`sum(${COST})`,
    })
    .from(aiUsage)
    .where(and(sql`${aiUsage.userId} is not null`, since(last30Days)))
    .groupBy(aiUsage.userId);
  return new Map(
    rows.flatMap((row) =>
      row.userId ? [[row.userId, { day: row.day / MICROS, month: row.month / MICROS }]] : [],
    ),
  );
}

/** Every AI call a user made, for the data export. */
export const exportAiUsage = async (db: Db, userId: string) => {
  const rows = await db
    .select({
      at: aiUsage.createdAt,
      task: aiUsage.task,
      ...{ provider: aiUsage.provider, model: aiUsage.model, status: aiUsage.status },
      ...{ inputTokens: aiUsage.inputTokens, outputTokens: aiUsage.outputTokens },
      cost: sql<number>`${COST}`,
    })
    .from(aiUsage)
    .where(eq(aiUsage.userId, userId))
    .orderBy(desc(aiUsage.createdAt), desc(aiUsage.id));
  return rows.map(({ cost, ...row }) => ({ ...row, costUsd: cost / MICROS }));
};
