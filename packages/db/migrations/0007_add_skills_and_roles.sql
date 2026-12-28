-- The columns of `job` are added by hand: for their two checks, Drizzle would rebuild the table, which is
-- no expand (ADR 0012).
CREATE TABLE `job_skill` (
	`job_id` integer NOT NULL,
	`skill_id` integer NOT NULL,
	`importance` text NOT NULL,
	`method` text NOT NULL,
	`mention` text NOT NULL,
	`weight` real NOT NULL,
	PRIMARY KEY(`job_id`, `skill_id`),
	FOREIGN KEY (`job_id`) REFERENCES `job`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`skill_id`) REFERENCES `skill`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "job_skill_importance_check" CHECK("job_skill"."importance" in ('required', 'preferred', 'unspecified')),
	CONSTRAINT "job_skill_method_check" CHECK("job_skill"."method" in ('dict', 'llm', 'both'))
);
--> statement-breakpoint
CREATE INDEX `job_skill_skill_id_job_id_weight_idx` ON `job_skill` (`skill_id`,`job_id`,`weight`);--> statement-breakpoint
CREATE TABLE `app_setting` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `role` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`slug` text NOT NULL,
	`label_en` text NOT NULL,
	`label_it` text,
	`retired_at` integer,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `role_slug_unique` ON `role` (`slug`);--> statement-breakpoint
CREATE TABLE `role_alias` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`role_id` integer NOT NULL,
	`alias` text NOT NULL,
	`match_key` text NOT NULL,
	`lang` text,
	`origin` text NOT NULL,
	FOREIGN KEY (`role_id`) REFERENCES `role`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "role_alias_lang_check" CHECK("role_alias"."lang" in ('en', 'it')),
	CONSTRAINT "role_alias_origin_check" CHECK("role_alias"."origin" in ('esco', 'onet', 'curated', 'owner'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `role_alias_match_key_unique` ON `role_alias` (`match_key`);--> statement-breakpoint
CREATE INDEX `role_alias_role_id_idx` ON `role_alias` (`role_id`);--> statement-breakpoint
CREATE TABLE `skill` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`slug` text NOT NULL,
	`label_en` text NOT NULL,
	`label_it` text,
	`category` text NOT NULL,
	`esco_uri` text,
	`added_in_taxonomy_version` integer NOT NULL,
	`retired_at` integer,
	`created_at` integer NOT NULL,
	CONSTRAINT "skill_category_check" CHECK("skill"."category" in ('programming_language', 'framework_library', 'cloud_platform', 'database', 'tool', 'practice', 'domain_knowledge', 'soft_skill', 'spoken_language'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `skill_slug_unique` ON `skill` (`slug`);--> statement-breakpoint
CREATE TABLE `skill_alias` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`skill_id` integer NOT NULL,
	`alias` text NOT NULL,
	`match_key` text NOT NULL,
	`lang` text,
	`origin` text NOT NULL,
	`is_ambiguous` integer NOT NULL,
	FOREIGN KEY (`skill_id`) REFERENCES `skill`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "skill_alias_lang_check" CHECK("skill_alias"."lang" in ('en', 'it')),
	CONSTRAINT "skill_alias_origin_check" CHECK("skill_alias"."origin" in ('esco', 'onet', 'curated', 'owner'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `skill_alias_match_key_skill_id_unique` ON `skill_alias` (`match_key`,`skill_id`);--> statement-breakpoint
CREATE INDEX `skill_alias_skill_id_idx` ON `skill_alias` (`skill_id`);--> statement-breakpoint
ALTER TABLE `job` ADD `role_id` integer REFERENCES role(id);--> statement-breakpoint
ALTER TABLE `job` ADD `seniority` text DEFAULT 'unknown' NOT NULL CONSTRAINT "job_seniority_check" CHECK("seniority" in ('intern', 'junior', 'mid', 'senior', 'lead', 'unknown'));--> statement-breakpoint
ALTER TABLE `job` ADD `skills_status` text DEFAULT 'pending' NOT NULL CONSTRAINT "job_skills_status_check" CHECK("skills_status" in ('pending', 'dictionary', 'done', 'llm_skipped'));--> statement-breakpoint
ALTER TABLE `job` ADD `skills_content_hash` text;--> statement-breakpoint
ALTER TABLE `job` ADD `taxonomy_version` integer;--> statement-breakpoint
ALTER TABLE `job` ADD `scoring_version` integer;--> statement-breakpoint
ALTER TABLE `job` ADD `skill_weight_total` real DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `job` ADD `skill_count` integer DEFAULT 0 NOT NULL;
