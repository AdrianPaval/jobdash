import { sql } from "drizzle-orm";

/** A list as one parameter, because a statement takes at most 100. */
export const inList = (values: (string | number)[]) =>
  sql`(select value from json_each(${JSON.stringify(values)}))`;
