CREATE TABLE `soundpad_mixers` (
	`campaign_id` integer PRIMARY KEY NOT NULL,
	`state` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`campaign_id`) REFERENCES `campaigns`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `sound_assets` ADD `hotkey` text;--> statement-breakpoint
ALTER TABLE `soundscapes` ADD `hotkey` text;