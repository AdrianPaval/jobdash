import type { Db } from "@jobdash/db/client";
import { getTableColumns, sql, type InferSelectModel, type SQL } from "drizzle-orm";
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
function insertIf(db: Db, table: SQLiteTable, row: Record<string, unknown>, condition: SQL) {
  const values = Object.entries(getTableColumns(table)).map(([key, column]) =>
    sql.param(row[key], column),
  );
  return db.insert(table).select(sql`select ${sql.join(values, sql`, `)} where ${condition}`);
}

/**
 * Inserts a row only while fewer than `cap` rows match `countWhere`, and its children only if it
 * went in. It is one `batch()`, so parallel calls can't pass the cap or leave a child without its
 * parent (ADR 0026). Rows give every column: the database's defaults don't apply.
 */
export async function insertCapped<T extends TableWithId>(
  db: Db,
  insert: {
    table: T;
    row: InferSelectModel<T> & { id: string };
    countWhere: SQL;
    cap: number;
    children?: Children[];
  },
): Promise<Result<void, "cap_reached">> {
  const { table, row, countWhere, cap, children = [] } = insert;
  const hasRoom = sql`(select count(*) from ${table} where ${countWhere}) < ${cap}`;
  const parentWentIn = sql`exists (select 1 from ${table} where ${table.id} = ${row.id})`;
  const [parent] = await db.batch([
    insertIf(db, table, row, hasRoom),
    ...children.flatMap((child) =>
      child.rows.map((childRow) => insertIf(db, child.table, childRow, parentWentIn)),
    ),
  ]);
  return parent.meta.changes === 1 ? ok(undefined) : fail("cap_reached");
}
