import type { Db } from "@jobdash/db/client";
import { getTableColumns, is, SQL, sql, type InferSelectModel } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";
import { fail, ok, type Result } from "./result";

type TableWithId = SQLiteTable & { id: SQLiteTable["_"]["columns"][string] };

/** Rows that belong to the new one. Build it with `childRows`, which checks them against their table. */
type Children = { table: SQLiteTable; rows: Record<string, unknown>[] };

export const childRows = <T extends SQLiteTable>(
  table: T,
  rows: InferSelectModel<T>[],
): Children => ({ table, rows });

/** `INSERT … SELECT … WHERE`: the statement that writes also checks the condition. */
export function insertIf(db: Db, table: SQLiteTable, row: Record<string, unknown>, condition: SQL) {
  const values = Object.entries(getTableColumns(table)).map(([key, column]) => {
    const value = row[key];
    if (value == null) return sql`null`;
    return is(value, SQL) ? value : sql.param(value, column);
  });
  return db.insert(table).select(sql`select ${sql.join(values, sql`, `)} where ${condition}`);
}

/**
 * Inserts a row only while fewer than `cap` rows match `countWhere`, and its children only if it
 * went in. It is one `batch()`, so parallel calls can't pass the cap or leave a child without its
 * parent (ADR 0026). It throws if the ID is taken. Rows give every column: the database's defaults don't apply.
 */
export async function insertCapped<T extends TableWithId>(
  db: Db,
  insert: {
    table: T;
    row: InferSelectModel<T> & { id: string };
    countWhere: SQL;
    cap: number;
    children?: Children[];
    /** More statements for the batch. They get the condition that the row went in, and must use it. */
    also?: (exists: SQL) => BatchItem<"sqlite">[];
  },
): Promise<Result<void, "cap_reached">> {
  const { table, row, countWhere, cap, children = [], also } = insert;
  const exists = sql`exists (select 1 from ${table} where ${table.id} = ${row.id})`;
  // A taken ID goes on to break the primary key, which undoes the whole batch.
  const mayGoIn = sql`((select count(*) from ${table} where ${countWhere}) < ${cap} or ${exists})`;
  const [parent] = await db.batch([
    insertIf(db, table, row, mayGoIn),
    ...children.flatMap((child) =>
      child.rows.map((childRow) => insertIf(db, child.table, childRow, exists)),
    ),
    ...(also?.(exists) ?? []),
  ]);
  return parent.meta.changes === 1 ? ok(undefined) : fail("cap_reached");
}
