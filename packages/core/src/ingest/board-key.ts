import { sql, type SQLWrapper } from "drizzle-orm";
import { systemOf } from "../jobs/attribution";

/**
 * A company's own job board is a source keyed `<ats>:<slug>`, such as "ashby:fiordo" (ADR 0019). No
 * other source has a colon in its key.
 */
export const isBoard = (sourceKey: string) => systemOf(sourceKey) !== null;

/** The same in SQL. */
export const isBoardSql = (sourceKey: SQLWrapper) => sql`instr(${sourceKey}, ':') > 0`;
