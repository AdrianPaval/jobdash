CREATE TABLE `source` (
	`key` text PRIMARY KEY NOT NULL,
	`adapter` text NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`high_water_mark` text,
	`last_ok_run_at` integer,
	`request_day` text,
	`request_count` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `source_run` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`ingest_run_id` integer NOT NULL,
	`source_key` text NOT NULL,
	`status` text NOT NULL,
	`fetched` integer NOT NULL,
	`new` integer NOT NULL,
	`updated` integer NOT NULL,
	`closed` integer DEFAULT 0 NOT NULL,
	`reopened` integer DEFAULT 0 NOT NULL,
	`invalid` integer NOT NULL,
	`problem` text,
	`duration_ms` integer NOT NULL,
	FOREIGN KEY (`ingest_run_id`) REFERENCES `ingest_run`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`source_key`) REFERENCES `source`(`key`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "source_run_status_check" CHECK("source_run"."status" in ('ok', 'degraded', 'failed'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `source_run_run_source_unique` ON `source_run` (`ingest_run_id`,`source_key`);--> statement-breakpoint
CREATE INDEX `source_run_source_key_id_idx` ON `source_run` (`source_key`,`id`);--> statement-breakpoint
CREATE TABLE `company` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`name_key` text NOT NULL,
	`website_url` text,
	`logo_url` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `company_name_key_unique` ON `company` (`name_key`);--> statement-breakpoint
CREATE TABLE `job` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`requisition_key` text NOT NULL,
	`company_id` integer NOT NULL,
	`representative_posting_id` integer,
	`title` text NOT NULL,
	`work_mode` text NOT NULL,
	`posted_at` integer NOT NULL,
	`is_remote` integer NOT NULL,
	`italy_eligible` integer NOT NULL,
	`first_seen_at` integer NOT NULL,
	`last_seen_at` integer NOT NULL,
	`closed_at` integer,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`company_id`) REFERENCES `company`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`representative_posting_id`) REFERENCES `posting`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "job_work_mode_check" CHECK("job"."work_mode" in ('remote', 'hybrid', 'onsite', 'unknown'))
);
--> statement-breakpoint
CREATE INDEX `job_requisition_key_idx` ON `job` (`requisition_key`);--> statement-breakpoint
CREATE INDEX `job_first_seen_at_idx` ON `job` (`first_seen_at`);--> statement-breakpoint
CREATE INDEX `job_open_posted_at_idx` ON `job` (`posted_at`,`id`) WHERE "job"."closed_at" is null;--> statement-breakpoint
CREATE TABLE `posting` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`source_key` text NOT NULL,
	`source_id` text NOT NULL,
	`job_id` integer NOT NULL,
	`company_id` integer NOT NULL,
	`title` text NOT NULL,
	`category` text NOT NULL,
	`url` text NOT NULL,
	`apply_url` text NOT NULL,
	`content_hash` text NOT NULL,
	`has_full_description` integer NOT NULL,
	`work_mode` text NOT NULL,
	`eligible_countries` text,
	`location_text` text,
	`city` text,
	`country` text,
	`salary_min` real,
	`salary_max` real,
	`salary_currency` text,
	`salary_period` text,
	`salary_text` text,
	`posted_at` integer,
	`expires_at` integer,
	`is_backlog` integer NOT NULL,
	`first_seen_at` integer NOT NULL,
	`last_seen_at` integer NOT NULL,
	`last_seen_run_id` integer NOT NULL,
	`missed_ok_runs` integer DEFAULT 0 NOT NULL,
	`closed_at` integer,
	`close_reason` text,
	`reopened_count` integer DEFAULT 0 NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`source_key`) REFERENCES `source`(`key`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`job_id`) REFERENCES `job`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`company_id`) REFERENCES `company`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "posting_category_check" CHECK("posting"."category" in ('software', 'data', 'devops', 'qa', 'design', 'product', 'it_support', 'security')),
	CONSTRAINT "posting_work_mode_check" CHECK("posting"."work_mode" in ('remote', 'hybrid', 'onsite', 'unknown')),
	CONSTRAINT "posting_salary_period_check" CHECK("posting"."salary_period" in ('year', 'month', 'day', 'hour')),
	CONSTRAINT "posting_close_reason_check" CHECK("posting"."close_reason" in ('expired', 'gone_410', 'status_closed', 'absent', 'stale'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `posting_source_key_source_id_unique` ON `posting` (`source_key`,`source_id`);--> statement-breakpoint
CREATE INDEX `posting_job_id_idx` ON `posting` (`job_id`);--> statement-breakpoint
CREATE INDEX `posting_open_source_key_idx` ON `posting` (`source_key`) WHERE "posting"."closed_at" is null;--> statement-breakpoint
CREATE INDEX `posting_closed_at_idx` ON `posting` (`closed_at`);--> statement-breakpoint
CREATE TABLE `posting_description` (
	`posting_id` integer PRIMARY KEY NOT NULL,
	`html_sanitized` text NOT NULL,
	`text_plain` text NOT NULL,
	`content_hash` text NOT NULL,
	FOREIGN KEY (`posting_id`) REFERENCES `posting`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `ingest_run` ADD `instance_id` text;--> statement-breakpoint
CREATE UNIQUE INDEX `ingest_run_instance_id_unique` ON `ingest_run` (`instance_id`);