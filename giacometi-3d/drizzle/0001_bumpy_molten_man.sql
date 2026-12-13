CREATE TABLE `bridge_keys` (
	`owner` text PRIMARY KEY NOT NULL,
	`token_hash` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bridge_keys_token_hash_unique` ON `bridge_keys` (`token_hash`);--> statement-breakpoint
CREATE TABLE `printer_reports` (
	`key` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`printer_id` text NOT NULL,
	`payload` text NOT NULL,
	`seen` text NOT NULL
);
