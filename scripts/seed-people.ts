/** The made-up guest and member of `pnpm db:seed`. Never in production. */
import { readdirSync, readFileSync } from "node:fs";
import { hashPassword } from "better-auth/crypto";
import { getPlatformProxy } from "wrangler";
import "./bundler-imports.ts";

const { createCore, randomIds } = await import("../packages/core/src/index.ts");
const { createDb } = await import("../packages/db/src/client.ts");
const { addUser, PASSWORD } = await import("../apps/web/src/server/auth/testing/accounts.ts");

export const PEOPLE = [
  { email: "guest@example.com", role: "user" },
  { email: "member@example.com", role: "member" },
] as const;

const MIGRATIONS = "packages/db/migrations";
/** What `seedSandbox` and the two accounts write, parents first. */
const TABLES = ["user", "account", "cv", "cv_skill", "user_pref", "application"];
/** IDs that another database may have given to another row. They travel as a slug. */
const BY_SLUG: Record<string, string> = { skill_id: "skill", target_role_id: "role" };

const quote = (value: unknown) =>
  value === null
    ? "NULL"
    : typeof value === "number"
      ? String(value)
      : `'${String(value).replaceAll("'", "''")}'`;

/** So that a table which `seedSandbox` starts to write can't be forgotten in `TABLES`. */
async function refuseUnknownRows(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT m.name FROM sqlite_master m JOIN pragma_table_info(m.name) c ON c.name = 'user_id'
       WHERE m.type = 'table'`,
    )
    .all<{ name: string }>();
  for (const { name } of results) {
    if (TABLES.includes(name)) continue;
    if (await db.prepare(`SELECT 1 FROM "${name}" LIMIT 1`).first())
      throw new Error(`The seed also writes ${name}: add it to TABLES`);
  }
}

/**
 * SQL that puts both accounts in, in place of older copies. The real `seedSandbox` makes the guest's
 * data on a throwaway database that has the same jobs, because the target may only take SQL.
 */
export async function peopleSql(jobsSql: string, now: Date): Promise<string> {
  const proxy = await getPlatformProxy<{ DB: D1Database }>({
    configPath: "apps/web/wrangler.jsonc",
    persist: false,
  });
  try {
    const { DB } = proxy.env;
    for (const file of readdirSync(MIGRATIONS)
      .filter((name) => name.endsWith(".sql"))
      .sort()) {
      const sql = readFileSync(`${MIGRATIONS}/${file}`, "utf8").split("--> statement-breakpoint");
      await DB.batch(sql.map((statement) => DB.prepare(statement)));
    }
    await DB.exec(jobsSql);
    const hash = await hashPassword(PASSWORD);
    const core = createCore({
      db: createDb(DB),
      files: {} as R2Bucket,
      clock: { now: () => now.getTime() },
      ids: randomIds,
    });
    for (const { email, role } of PEOPLE) {
      const id = await addUser({ DB }, hash, email, role);
      const seeded = await core.visitor().seedSandbox(id);
      if (seeded !== (role === "user")) throw new Error(`The demo data of the ${role} went wrong`);
    }
    await DB.prepare("UPDATE user SET last_active_at = ?").bind(now.getTime()).run();

    await refuseUnknownRows(DB);
    const lines = PEOPLE.map(({ email }) => `DELETE FROM user WHERE email = ${quote(email)};`);
    for (const table of TABLES) {
      const { results } = await DB.prepare(`SELECT * FROM "${table}"`).all();
      for (const row of results) {
        const values = await Promise.all(
          Object.entries(row).map(async ([column, value]) => {
            const other = BY_SLUG[column];
            if (!other || value === null) return quote(value);
            const slug = await DB.prepare(`SELECT slug FROM "${other}" WHERE id = ?`)
              .bind(value)
              .first("slug");
            return `(SELECT id FROM "${other}" WHERE slug = ${quote(slug)})`;
          }),
        );
        const columns = Object.keys(row).map((column) => `"${column}"`);
        lines.push(`INSERT INTO "${table}" (${columns.join(", ")}) VALUES (${values.join(", ")});`);
      }
    }
    return lines.join("\n");
  } finally {
    await proxy.dispose();
  }
}
