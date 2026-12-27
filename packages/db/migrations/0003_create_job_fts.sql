-- The words of the open jobs (ADR 0018). Written by hand: Drizzle doesn't model virtual tables.
-- The role and skill labels stay empty until issue #10, because no column can be added later.
CREATE VIRTUAL TABLE `job_fts` USING fts5(
	`title`,
	`company`,
	`role_labels`,
	`skill_labels`,
	tokenize = "unicode61 remove_diacritics 2 tokenchars '+#'"
);
--> statement-breakpoint
INSERT INTO `job_fts` (`rowid`, `title`, `company`, `role_labels`, `skill_labels`)
SELECT `job`.`id`, `job`.`title`, `company`.`name`, '', ''
FROM `job` INNER JOIN `company` ON `company`.`id` = `job`.`company_id`
WHERE `job`.`closed_at` IS NULL;
