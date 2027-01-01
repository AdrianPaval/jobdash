ALTER TABLE `posting` ADD `salary_origin` text CONSTRAINT "posting_salary_origin_check" CHECK("salary_origin" in ('field', 'text'));--> statement-breakpoint
ALTER TABLE `posting` ADD `salary_annual_eur_min` integer;--> statement-breakpoint
ALTER TABLE `posting` ADD `salary_annual_eur_max` integer;--> statement-breakpoint
ALTER TABLE `posting` ADD `salary_parser_version` integer;--> statement-breakpoint
ALTER TABLE `posting` ADD `salary_config_version` integer;
