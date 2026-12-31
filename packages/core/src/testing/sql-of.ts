import type { SQL } from "drizzle-orm";
import { SQLiteSyncDialect } from "drizzle-orm/sqlite-core";

/** Statements as one SQL text, one per line, for `wrangler d1 execute` and `D1Database.exec`. */
export function sqlOf(statements: unknown[]) {
  const dialect = new SQLiteSyncDialect();
  return statements
    .map((statement) => {
      const { getSQL } = statement as { getSQL: () => SQL };
      const { sql: text } = dialect.sqlToQuery(getSQL.call(statement).inlineParams());
      // On one line, a comment would hide what follows it.
      return `${text.replace(/^\s*--.*$/gm, "").replace(/\s*\n\s*/g, " ")};`;
    })
    .join("\n");
}
