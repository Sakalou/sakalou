CREATE TABLE `posts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`category` text NOT NULL,
	`slug` text NOT NULL,
	`title` text NOT NULL,
	`description` text NOT NULL,
	`date` text NOT NULL,
	`cover` text NOT NULL,
	`track_url` text,
	`status` text DEFAULT 'published' NOT NULL,
	`body` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `posts_category_slug_idx` ON `posts` (`category`,`slug`);--> statement-breakpoint
CREATE INDEX `posts_category_date_idx` ON `posts` (`category`,`date`);