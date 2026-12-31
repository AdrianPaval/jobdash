import { user } from "@jobdash/db/schema/auth";
import { sql, type SQLWrapper } from "drizzle-orm";

/** For modules that keep a user's ID but don't own the users. */
export const userExists = (id: SQLWrapper) =>
  sql`exists (select 1 from ${user} where ${user.id} = ${id})`;
