ALTER TABLE `combat_participants` ADD `name_revealed` integer DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE `combat_participants` SET `name_revealed` = 1;
