CREATE TABLE `market_day` (
	`day` text PRIMARY KEY NOT NULL,
	`completed_at` integer,
	`degraded_sources` text NOT NULL,
	`metric_versions` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `market_stat` (
	`metric` text NOT NULL,
	`scope` text NOT NULL,
	`role_id` integer DEFAULT 0 NOT NULL,
	`day` text NOT NULL,
	`skill_id` integer DEFAULT 0 NOT NULL,
	`bucket` text DEFAULT '' NOT NULL,
	`value` real NOT NULL,
	`sample_size` integer NOT NULL,
	`version` integer NOT NULL,
	PRIMARY KEY(`metric`, `scope`, `role_id`, `day`, `skill_id`, `bucket`)
) WITHOUT ROWID;
