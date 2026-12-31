import { sql } from "drizzle-orm";
import { check, index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { user } from "./auth";
import { oneOf } from "./ingest";

/** What an invite can make of someone. Never the owner (ADR 0021). */
export const INVITE_ROLES = ["user", "member"] as const;
export const INVITE_LANGUAGES = ["en", "it"] as const;

const time = (name: string) => integer(name, { mode: "timestamp_ms" });

/** Permission to create an account (ADR 0021). Its status is derived, never stored. */
export const invite = sqliteTable(
  "invite",
  {
    id: text("id").primaryKey(),
    /** SHA-256 of the code. The code itself is shown once and stored nowhere. */
    codeHash: text("code_hash").notNull().unique(),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** When set, only this address can use the invite, once. Cleared when its account is deleted. */
    email: text("email"),
    role: text("role", { enum: INVITE_ROLES }).notNull(),
    /** The language of the invite page. */
    lang: text("lang", { enum: INVITE_LANGUAGES }).notNull().default("en"),
    maxUses: integer("max_uses").notNull().default(1),
    expiresAt: time("expires_at").notNull(),
    revokedAt: time("revoked_at"),
    createdAt: time("created_at").notNull(),
  },
  (table) => [
    check("invite_role_check", oneOf(table.role, INVITE_ROLES)),
    check("invite_lang_check", oneOf(table.lang, INVITE_LANGUAGES)),
    check("invite_max_uses_check", sql`${table.maxUses} between 1 and 10`),
  ],
);

/**
 * One use of an invite, claimed just before its user is created. Counting these rows is counting the
 * uses, so there is no number that could disagree with them.
 */
export const inviteRedemption = sqliteTable(
  "invite_redemption",
  {
    id: text("id").primaryKey(),
    inviteId: text("invite_id")
      .notNull()
      .references(() => invite.id, { onDelete: "cascade" }),
    /**
     * The new user's ID, chosen before the user exists, so it can't be a foreign key. Null once that
     * account is deleted: the use stays spent, and nothing points at the person.
     */
    userId: text("user_id").unique(),
    claimedAt: time("claimed_at").notNull(),
  },
  (table) => [index("invite_redemption_invite_id_idx").on(table.inviteId)],
);

/** Wrong codes per network address and period, to stop guessing. Rows go after a day. */
export const inviteCheck = sqliteTable(
  "invite_check",
  {
    address: text("address").notNull(),
    periodMs: integer("period_ms").notNull(),
    startedAt: time("started_at").notNull(),
    count: integer("count").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.address, table.periodMs, table.startedAt] }),
    index("invite_check_started_at_idx").on(table.startedAt),
  ],
);
