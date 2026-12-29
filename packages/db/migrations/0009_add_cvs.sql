-- `ON DELETE SET NULL` in the last line is added by hand: Drizzle leaves it out of an added column.
CREATE TABLE `cv` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`language` text NOT NULL,
	`target_role_id` integer,
	`content` text NOT NULL,
	`content_schema_version` integer NOT NULL,
	`template` text NOT NULL,
	`template_options` text NOT NULL,
	`cloned_from_cv_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`target_role_id`) REFERENCES `role`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`cloned_from_cv_id`) REFERENCES `cv`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "cv_language_check" CHECK("cv"."language" in ('en', 'it')),
	CONSTRAINT "cv_template_check" CHECK("cv"."template" in ('letter', 'compact'))
);
--> statement-breakpoint
CREATE INDEX `cv_user_id_idx` ON `cv` (`user_id`);--> statement-breakpoint
CREATE TABLE `cv_skill` (
	`cv_id` text NOT NULL,
	`skill_id` integer NOT NULL,
	`years` integer,
	`level` text,
	PRIMARY KEY(`cv_id`, `skill_id`),
	FOREIGN KEY (`cv_id`) REFERENCES `cv`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`skill_id`) REFERENCES `skill`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "cv_skill_years_check" CHECK("cv_skill"."years" between 0 and 40),
	CONSTRAINT "cv_skill_level_check" CHECK("cv_skill"."level" in ('A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'native'))
);
--> statement-breakpoint
ALTER TABLE `user_pref` ADD `active_cv_id` text REFERENCES cv(id) ON DELETE SET NULL;