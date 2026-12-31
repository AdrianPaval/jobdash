CREATE TABLE `application` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`job_id` integer,
	`external_title` text,
	`external_company` text,
	`external_url` text,
	`external_closed_on` text,
	`status` text NOT NULL,
	`status_since` text,
	`notes` text,
	`next_step_on` text,
	`next_step_label` text,
	`sort_order` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`job_id`) REFERENCES `job`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "application_status_check" CHECK("application"."status" in ('saved', 'applied', 'interviewing', 'offer', 'rejected', 'withdrawn')),
	CONSTRAINT "application_job_check" CHECK("application"."job_id" is not null or ("application"."external_title" is not null and "application"."external_company" is not null)),
	CONSTRAINT "application_status_since_check" CHECK("application"."status" = 'saved' or "application"."status_since" is not null),
	CONSTRAINT "application_next_step_check" CHECK("application"."next_step_label" is null or "application"."next_step_on" is not null)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `application_user_id_job_id_unique` ON `application` (`user_id`,`job_id`);--> statement-breakpoint
CREATE INDEX `application_user_id_status_sort_order_idx` ON `application` (`user_id`,`status`,`sort_order`);