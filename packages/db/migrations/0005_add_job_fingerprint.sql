ALTER TABLE `job` ADD `fingerprint` text;--> statement-breakpoint
CREATE INDEX `job_fingerprint_first_seen_at_idx` ON `job` (`fingerprint`,`first_seen_at`);--> statement-breakpoint
-- Written by hand: the jobs we have already. Each has one posting, and only remote ones exist. It has
-- to give what `fingerprintOf` gives, which `fingerprint.test.ts` checks.
UPDATE `job` SET `fingerprint` = (
	SELECT `job`.`requisition_key` || '|remote:' || CASE `eligible_countries`
		WHEN '[]' THEN '*'
		ELSE (SELECT group_concat(`value`, ',' ORDER BY `value`) FROM json_each(`eligible_countries`))
	END
	FROM `posting`
	WHERE `posting`.`id` = `job`.`representative_posting_id` AND `posting`.`work_mode` = 'remote'
);
