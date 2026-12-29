CREATE TABLE `invite` (
	`id` text PRIMARY KEY NOT NULL,
	`code_hash` text NOT NULL,
	`created_by` text NOT NULL,
	`email` text,
	`role` text NOT NULL,
	`lang` text DEFAULT 'en' NOT NULL,
	`max_uses` integer DEFAULT 1 NOT NULL,
	`expires_at` integer NOT NULL,
	`revoked_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "invite_role_check" CHECK("invite"."role" in ('user', 'member')),
	CONSTRAINT "invite_lang_check" CHECK("invite"."lang" in ('en', 'it')),
	CONSTRAINT "invite_max_uses_check" CHECK("invite"."max_uses" between 1 and 10)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `invite_code_hash_unique` ON `invite` (`code_hash`);--> statement-breakpoint
CREATE TABLE `invite_check` (
	`address` text NOT NULL,
	`period_ms` integer NOT NULL,
	`started_at` integer NOT NULL,
	`count` integer NOT NULL,
	PRIMARY KEY(`address`, `period_ms`, `started_at`)
);
--> statement-breakpoint
CREATE INDEX `invite_check_started_at_idx` ON `invite_check` (`started_at`);--> statement-breakpoint
CREATE TABLE `invite_redemption` (
	`id` text PRIMARY KEY NOT NULL,
	`invite_id` text NOT NULL,
	`user_id` text,
	`claimed_at` integer NOT NULL,
	FOREIGN KEY (`invite_id`) REFERENCES `invite`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `invite_redemption_user_id_unique` ON `invite_redemption` (`user_id`);--> statement-breakpoint
CREATE INDEX `invite_redemption_invite_id_idx` ON `invite_redemption` (`invite_id`);--> statement-breakpoint
ALTER TABLE `user` ADD `last_active_at` integer;