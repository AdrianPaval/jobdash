CREATE TABLE `application_event` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL,
	`user_id` text NOT NULL,
	`status` text NOT NULL,
	`happened_on` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `application`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "application_event_status_check" CHECK("application_event"."status" in ('applied', 'interviewing', 'offer', 'rejected', 'withdrawn'))
);
--> statement-breakpoint
CREATE INDEX `application_event_application_id_created_at_idx` ON `application_event` (`application_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `cv_snapshot` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`cv_id` text,
	`cv_name` text NOT NULL,
	`language` text NOT NULL,
	`target_role` text,
	`template` text NOT NULL,
	`template_options` text NOT NULL,
	`content` text NOT NULL,
	`content_schema_version` integer NOT NULL,
	`skills` text NOT NULL,
	`content_hash` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`cv_id`) REFERENCES `cv`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cv_snapshot_user_id_cv_id_content_hash_unique` ON `cv_snapshot` (`user_id`,`cv_id`,`content_hash`);--> statement-breakpoint
ALTER TABLE `application` ADD `cv_snapshot_id` text REFERENCES cv_snapshot(id);--> statement-breakpoint
ALTER TABLE `application` ADD `cv_recorded_at` integer;--> statement-breakpoint
CREATE INDEX `application_cv_snapshot_id_idx` ON `application` (`cv_snapshot_id`);