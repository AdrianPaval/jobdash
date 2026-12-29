import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { z } from "zod";

/*
 * Better Auth's tables. Generated with `npx auth@1.7.32 generate`, then edited: the role and
 * account constraints are ours, and the SQL time defaults are gone because Better Auth sends times.
 */

/** `admin` is the owner, `user` a guest (ADR 0021). */
const ROLES = ["admin", "member", "user"] as const;
export const roleSchema = z.enum(ROLES);
export type Role = z.infer<typeof roleSchema>;

const time = (name: string) => integer(name, { mode: "timestamp_ms" });

export const user = sqliteTable(
  "user",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: integer("email_verified", { mode: "boolean" }).default(false).notNull(),
    image: text("image"),
    createdAt: time("created_at").notNull(),
    updatedAt: time("updated_at").notNull(),
    role: text("role", { enum: ROLES }).default("user").notNull(),
    banned: integer("banned", { mode: "boolean" }).default(false),
    banReason: text("ban_reason"),
    banExpires: time("ban_expires"),
    twoFactorEnabled: integer("two_factor_enabled", { mode: "boolean" }).default(false),
    /** Ours, not Better Auth's: the last signed-in request, written once a day at most (ADR 0023). */
    lastActiveAt: time("last_active_at"),
    /** Ours too, and only of guests: the version of the demo data they got. Null is none (ADR 0023). */
    sandboxSeedVersion: integer("sandbox_seed_version"),
    welcomeDismissedAt: time("welcome_dismissed_at"),
    /** The day of the last Reset sandbox, `YYYY-MM-DD` in UTC, and how many there were on it. */
    sandboxResetsOn: text("sandbox_resets_on"),
    sandboxResets: integer("sandbox_resets"),
  },
  (table) => [
    check("user_role_check", sql`${table.role} IN ('admin', 'member', 'user')`),
    // There is exactly one owner (ADR 0021).
    uniqueIndex("user_single_owner_idx")
      .on(table.role)
      .where(sql`${table.role} = 'admin'`),
  ],
);

const userId = () =>
  text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });

export const session = sqliteTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: time("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: time("created_at").notNull(),
    updatedAt: time("updated_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: userId(),
    impersonatedBy: text("impersonated_by"),
    /** Whether this sign-in passed the second factor. Better Auth doesn't record it. */
    twoFactorPassed: integer("two_factor_passed", { mode: "boolean" }),
  },
  (table) => [index("session_user_id_idx").on(table.userId)],
);

export const account = sqliteTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: userId(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: time("access_token_expires_at"),
    refreshTokenExpiresAt: time("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: time("created_at").notNull(),
    updatedAt: time("updated_at").notNull(),
  },
  (table) => [
    index("account_user_id_idx").on(table.userId),
    uniqueIndex("account_provider_account_idx").on(table.providerId, table.accountId),
  ],
);

/** Has no user column, so deleting a user cleans it up by value (`purgeUser` in core). */
export const verification = sqliteTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: time("expires_at").notNull(),
    createdAt: time("created_at").notNull(),
    updatedAt: time("updated_at").notNull(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

export const twoFactor = sqliteTable(
  "two_factor",
  {
    id: text("id").primaryKey(),
    secret: text("secret").notNull(),
    backupCodes: text("backup_codes").notNull(),
    userId: userId(),
    verified: integer("verified", { mode: "boolean" }).default(true),
    failedVerificationCount: integer("failed_verification_count").default(0),
    lockedUntil: time("locked_until"),
  },
  (table) => [index("two_factor_user_id_idx").on(table.userId)],
);

export const rateLimit = sqliteTable("rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: integer("last_request").notNull(),
});
