import { drizzle } from "drizzle-orm/d1";
import * as schema from "./schema/index";

/** Create one client per request: a Worker can't share I/O between requests. */
export function createDb(d1: D1Database) {
  return drizzle(d1, { schema });
}

export type Db = ReturnType<typeof createDb>;
