CREATE TABLE `album_photos` (
	`album_id` text NOT NULL,
	`photo_id` text NOT NULL,
	`sort_order` integer NOT NULL,
	`caption` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY(`album_id`, `photo_id`),
	FOREIGN KEY (`album_id`) REFERENCES `albums`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`photo_id`) REFERENCES `photos`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `album_photos_order_idx` ON `album_photos` (`album_id`,`sort_order`);--> statement-breakpoint
CREATE INDEX `album_photos_photo_idx` ON `album_photos` (`photo_id`);--> statement-breakpoint
CREATE TABLE `albums` (
	`id` text PRIMARY KEY NOT NULL,
	`parent_id` text,
	`title` text NOT NULL,
	`description` text,
	`cover_photo_id` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`parent_id`) REFERENCES `albums`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`cover_photo_id`) REFERENCES `photos`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "albums_title" CHECK(length(trim("albums"."title")) > 0),
	CONSTRAINT "albums_parent" CHECK("albums"."parent_id" <> "albums"."id")
);
--> statement-breakpoint
CREATE INDEX `albums_parent_idx` ON `albums` (`parent_id`);--> statement-breakpoint
CREATE INDEX `albums_cover_idx` ON `albums` (`cover_photo_id`);--> statement-breakpoint
CREATE TABLE `photo_variants` (
	`id` integer PRIMARY KEY NOT NULL,
	`photo_id` text NOT NULL,
	`kind` text DEFAULT 'image' NOT NULL,
	`storage_key` text NOT NULL,
	`width` integer NOT NULL,
	`height` integer NOT NULL,
	`format` text DEFAULT 'webp' NOT NULL,
	`size_bytes` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`photo_id`) REFERENCES `photos`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "photo_variants_dimensions" CHECK("photo_variants"."width" > 0 AND "photo_variants"."height" > 0 AND "photo_variants"."size_bytes" > 0),
	CONSTRAINT "photo_variants_type" CHECK("photo_variants"."kind" = 'image' AND "photo_variants"."format" = 'webp')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `photo_variants_key_idx` ON `photo_variants` (`storage_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `photo_variants_size_idx` ON `photo_variants` (`photo_id`,`kind`,`width`,`format`);--> statement-breakpoint
CREATE TABLE `photos` (
	`id` text PRIMARY KEY NOT NULL,
	`alt` text NOT NULL,
	`width` integer NOT NULL,
	`height` integer NOT NULL,
	`thumbhash` text NOT NULL,
	`taken_at` integer,
	`lat` real,
	`lng` real,
	`location_visible` integer DEFAULT true NOT NULL,
	`source_hash` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	`deleted_at` integer,
	CONSTRAINT "photos_alt" CHECK(length(trim("photos"."alt")) > 0),
	CONSTRAINT "photos_dimensions" CHECK("photos"."width" > 0 AND "photos"."height" > 0),
	CONSTRAINT "photos_location_visible" CHECK("photos"."location_visible" IN (0, 1)),
	CONSTRAINT "photos_coordinates" CHECK(("photos"."lat" IS NULL AND "photos"."lng" IS NULL) OR
    ("photos"."lat" IS NOT NULL AND "photos"."lng" IS NOT NULL AND "photos"."lat" BETWEEN -90 AND 90 AND "photos"."lng" BETWEEN -180 AND 180))
);
--> statement-breakpoint
CREATE INDEX `photos_source_hash_idx` ON `photos` (`source_hash`);--> statement-breakpoint
CREATE INDEX `photos_deleted_created_idx` ON `photos` (`deleted_at`,`created_at`);--> statement-breakpoint
CREATE INDEX `photos_taken_at_idx` ON `photos` (`taken_at`);--> statement-breakpoint
CREATE TABLE `post_photo_usages` (
	`photo_id` text NOT NULL,
	`post_id` integer NOT NULL,
	`version` text NOT NULL,
	PRIMARY KEY(`photo_id`, `post_id`, `version`),
	FOREIGN KEY (`photo_id`) REFERENCES `photos`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`post_id`) REFERENCES `posts`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "post_photo_usages_version" CHECK("post_photo_usages"."version" IN ('published','draft'))
);
--> statement-breakpoint
CREATE INDEX `post_photo_usages_post_idx` ON `post_photo_usages` (`post_id`,`version`);--> statement-breakpoint

-- Extend posts in place. Old readers and the .svx importer still use cover and body.
ALTER TABLE posts ADD COLUMN cover_photo_id TEXT REFERENCES photos(id) ON DELETE RESTRICT;
--> statement-breakpoint
ALTER TABLE posts ADD COLUMN album_id TEXT REFERENCES albums(id) ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE posts ADD COLUMN show_photo_locations INTEGER DEFAULT true NOT NULL
  CONSTRAINT posts_show_photo_locations CHECK (show_photo_locations IN (0, 1));
--> statement-breakpoint
CREATE INDEX posts_cover_idx ON posts (cover_photo_id);
--> statement-breakpoint
CREATE INDEX posts_album_idx ON posts (album_id);
--> statement-breakpoint
CREATE TRIGGER albums_no_cycle_insert
AFTER INSERT ON albums
WHEN NEW.parent_id IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'album hierarchy cycle')
  WHERE EXISTS (
    WITH RECURSIVE ancestors(id) AS (
      SELECT NEW.parent_id
      UNION
      SELECT albums.parent_id FROM albums JOIN ancestors ON albums.id = ancestors.id
    )
    SELECT 1 FROM ancestors WHERE id = NEW.id
  );
END;
--> statement-breakpoint
CREATE TRIGGER albums_no_cycle_update
AFTER UPDATE OF parent_id ON albums
WHEN NEW.parent_id IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'album hierarchy cycle')
  WHERE EXISTS (
    WITH RECURSIVE ancestors(id) AS (
      SELECT NEW.parent_id
      UNION
      SELECT albums.parent_id FROM albums JOIN ancestors ON albums.id = ancestors.id
    )
    SELECT 1 FROM ancestors WHERE id = NEW.id
  );
END;
