ALTER TABLE `battle_maps` ADD `dm_annotations` text;--> statement-breakpoint
ALTER TABLE `battle_maps` ADD `dm_layer_visible` integer DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `battle_maps` ADD `movement_trails` text;--> statement-breakpoint
ALTER TABLE `battle_maps` ADD `show_trails` integer DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `encounters` ADD `plan` text;