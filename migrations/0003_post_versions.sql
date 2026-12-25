-- Keep the source tables until the versions and their photo references are copied.
ALTER TABLE posts RENAME TO old_posts;--> statement-breakpoint
CREATE TABLE old_usages AS SELECT * FROM post_photo_usages;--> statement-breakpoint
DROP TABLE post_photo_usages;--> statement-breakpoint
DROP INDEX posts_category_slug_idx;--> statement-breakpoint
CREATE TABLE `posts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`category` text NOT NULL,
	`slug` text NOT NULL,
	`status` text NOT NULL,
	`editor_revision` text NOT NULL,
	`first_published_at` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	CONSTRAINT "posts_status" CHECK("posts"."status" in ('draft','published','unpublished'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `posts_category_slug_idx` ON `posts` (`category`,`slug`);--> statement-breakpoint
CREATE UNIQUE INDEX `posts_revision_idx` ON `posts` (`editor_revision`);
--> statement-breakpoint
-- Imported publication times are unknown. Never infer them from the ride or import date.
INSERT INTO posts (id,category,slug,status,editor_revision,created_at,updated_at)
SELECT id,category,slug,status,coalesce(editor_revision,lower(hex(randomblob(4)) || '-' ||
 hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-8' ||
 substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))),created_at,updated_at
FROM old_posts;--> statement-breakpoint
UPDATE sqlite_sequence SET seq=max(seq,(SELECT seq FROM sqlite_sequence WHERE name='old_posts'))
WHERE name='posts' AND EXISTS (SELECT 1 FROM sqlite_sequence WHERE name='old_posts');--> statement-breakpoint
CREATE TABLE `post_versions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`post_id` integer NOT NULL,
	`slot` text NOT NULL,
	`published_at` integer,
	`title` text NOT NULL,
	`description` text NOT NULL,
	`seo_title` text,
	`seo_description` text,
	`social_title` text,
	`social_description` text,
	`date` text NOT NULL,
	`cover` text NOT NULL,
	`cover_photo_id` text,
	`album_id` text,
	`show_photo_locations` integer DEFAULT true NOT NULL,
	`track_url` text,
	`body` text NOT NULL,
	FOREIGN KEY (`post_id`) REFERENCES `posts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`cover_photo_id`) REFERENCES `photos`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`album_id`) REFERENCES `albums`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "versions_slot" CHECK("post_versions"."slot" in ('draft','current','previous')),
	CONSTRAINT "versions_locations" CHECK("post_versions"."show_photo_locations" IN (0, 1))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `post_versions_slot_idx` ON `post_versions` (`post_id`,`slot`);--> statement-breakpoint
CREATE INDEX `versions_cover_idx` ON `post_versions` (`cover_photo_id`);--> statement-breakpoint
CREATE INDEX `versions_album_idx` ON `post_versions` (`album_id`);--> statement-breakpoint
INSERT INTO post_versions (id,post_id,slot,title,description,seo_title,seo_description,
 social_title,social_description,date,cover,cover_photo_id,album_id,show_photo_locations,track_url,body)
SELECT id,id,CASE status WHEN 'published' THEN 'current' ELSE 'draft' END,
 title,description,seo_title,seo_description,social_title,social_description,date,cover,
 cover_photo_id,album_id,show_photo_locations,track_url,body FROM old_posts;--> statement-breakpoint
CREATE TABLE `post_photo_usages` (
	`photo_id` text NOT NULL,
	`version_id` integer NOT NULL,
	PRIMARY KEY(`photo_id`, `version_id`),
	FOREIGN KEY (`photo_id`) REFERENCES `photos`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`version_id`) REFERENCES `post_versions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `usages_version_idx` ON `post_photo_usages` (`version_id`);--> statement-breakpoint
INSERT INTO post_photo_usages (photo_id,version_id)
SELECT u.photo_id,(SELECT p.id FROM old_posts p WHERE p.id=u.post_id AND p.status=u.version)
FROM old_usages u;--> statement-breakpoint
DROP TABLE old_usages;--> statement-breakpoint
DROP TABLE old_posts;
