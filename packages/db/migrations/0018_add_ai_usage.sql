CREATE TABLE `ai_usage` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`payer` text NOT NULL,
	`task` text NOT NULL,
	`provider` text NOT NULL,
	`model` text NOT NULL,
	`status` text NOT NULL,
	`est_cost_micros` integer NOT NULL,
	`actual_cost_micros` integer,
	`input_tokens` integer,
	`output_tokens` integer,
	`batch_id` text,
	`created_at` integer NOT NULL,
	`settled_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "ai_usage_payer_check" CHECK("ai_usage"."payer" in ('system', 'admin', 'member', 'user')),
	CONSTRAINT "ai_usage_provider_check" CHECK("ai_usage"."provider" in ('anthropic', 'openai')),
	CONSTRAINT "ai_usage_status_check" CHECK("ai_usage"."status" in ('reserved', 'settled', 'released'))
);
--> statement-breakpoint
CREATE INDEX `ai_usage_created_at_idx` ON `ai_usage` (`created_at`);--> statement-breakpoint
CREATE INDEX `ai_usage_user_id_created_at_idx` ON `ai_usage` (`user_id`,`created_at`);