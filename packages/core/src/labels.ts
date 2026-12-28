import { sql, type SQLWrapper } from "drizzle-orm";

/** A name of the catalog in both languages. */
export type Label = { en: string; it: string };

/** The Italian label of a skill or a role. It is stored only when it isn't the English one. */
export const italianLabel = (table: { labelEn: SQLWrapper; labelIt: SQLWrapper }) =>
  sql<string>`coalesce(${table.labelIt}, ${table.labelEn})`;
