import { check, index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { user } from "./auth";
import { oneOf } from "./ingest";

export const AI_PROVIDERS = ["anthropic", "openai"] as const;
export const AI_USAGE_STATUSES = ["reserved", "settled", "released"] as const;
/** Whose limits a call counted against: the app's own work, or a user in the role they had then. */
export const AI_PAYERS = ["system", "admin", "member", "user"] as const;

/**
 * The spend ledger (ADR 0007): one row per attempt, written before the call. Money is in micros, a
 * millionth of a US dollar.
 */
export const aiUsage = sqliteTable(
  "ai_usage",
  {
    /** Fixed by whoever reserves, so that a repeated Workflow step finds its row again. */
    id: text("id").primaryKey(),
    /** Null for the app's own work, and once the account is gone: what it spent still counts. */
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    payer: text("payer", { enum: AI_PAYERS }).notNull(),
    task: text("task").notNull(),
    provider: text("provider", { enum: AI_PROVIDERS }).notNull(),
    model: text("model").notNull(),
    status: text("status", { enum: AI_USAGE_STATUSES }).notNull(),
    estCostMicros: integer("est_cost_micros").notNull(),
    actualCostMicros: integer("actual_cost_micros"),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    /** The provider's own name for a batch. */
    batchId: text("batch_id"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    settledAt: integer("settled_at", { mode: "timestamp_ms" }),
  },
  (table) => [
    index("ai_usage_created_at_idx").on(table.createdAt),
    index("ai_usage_user_id_created_at_idx").on(table.userId, table.createdAt),
    check("ai_usage_payer_check", oneOf(table.payer, AI_PAYERS)),
    check("ai_usage_provider_check", oneOf(table.provider, AI_PROVIDERS)),
    check("ai_usage_status_check", oneOf(table.status, AI_USAGE_STATUSES)),
  ],
);
