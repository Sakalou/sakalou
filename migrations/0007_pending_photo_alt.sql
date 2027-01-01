-- D1 keeps foreign keys enabled. Preserve rows affected by ON DELETE CASCADE.
PRAGMA defer_foreign_keys=ON;--> statement-breakpoint
CREATE TABLE _variants_0007 AS SELECT * FROM photo_variants;--> statement-breakpoint
CREATE TABLE _photos_0007 AS SELECT * FROM photos;--> statement-breakpoint
DROP TABLE photos;--> statement-breakpoint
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
	CONSTRAINT "photos_dimensions" CHECK("photos"."width" > 0 AND "photos"."height" > 0),
	CONSTRAINT "photos_location_visible" CHECK("photos"."location_visible" IN (0, 1)),
	CONSTRAINT "photos_coordinates" CHECK(("photos"."lat" IS NULL AND "photos"."lng" IS NULL) OR
    ("photos"."lat" IS NOT NULL AND "photos"."lng" IS NOT NULL AND "photos"."lat" BETWEEN -90 AND 90 AND "photos"."lng" BETWEEN -180 AND 180))
);
--> statement-breakpoint
INSERT INTO `photos`("id", "alt", "width", "height", "thumbhash", "taken_at", "lat", "lng", "location_visible", "source_hash", "created_at", "updated_at", "deleted_at") SELECT "id", "alt", "width", "height", "thumbhash", "taken_at", "lat", "lng", "location_visible", "source_hash", "created_at", "updated_at", "deleted_at" FROM _photos_0007;--> statement-breakpoint
INSERT INTO photo_variants SELECT * FROM _variants_0007;--> statement-breakpoint
DROP TABLE _variants_0007;--> statement-breakpoint
DROP TABLE _photos_0007;--> statement-breakpoint
CREATE INDEX `photos_source_hash_idx` ON `photos` (`source_hash`);--> statement-breakpoint
CREATE INDEX `photos_deleted_created_idx` ON `photos` (`deleted_at`,`created_at`);--> statement-breakpoint
CREATE INDEX `photos_taken_at_idx` ON `photos` (`taken_at`);
--> statement-breakpoint
-- Check inside the same transaction as the version rotation.
CREATE TRIGGER current_cover_alt
BEFORE INSERT ON post_versions
WHEN NEW.slot='current' AND EXISTS (
  SELECT 1 FROM photos WHERE id=NEW.cover_photo_id AND trim(alt)=''
)
BEGIN
  SELECT RAISE(ABORT, 'missing photo alt');
END;
--> statement-breakpoint
CREATE TRIGGER current_body_alt
BEFORE INSERT ON post_photo_usages
WHEN EXISTS (
  SELECT 1 FROM photos p, post_versions v
  WHERE p.id=NEW.photo_id AND v.id=NEW.version_id AND v.slot='current' AND trim(p.alt)=''
)
BEGIN
  SELECT RAISE(ABORT, 'missing photo alt');
END;
--> statement-breakpoint
CREATE TRIGGER published_photo_alt
BEFORE UPDATE OF alt ON photos
WHEN trim(NEW.alt)='' AND EXISTS (
  SELECT 1 FROM post_versions v JOIN posts p ON p.id=v.post_id
  WHERE p.status='published' AND v.slot='current'
    AND (v.cover_photo_id=OLD.id OR EXISTS (
      SELECT 1 FROM post_photo_usages u WHERE u.version_id=v.id AND u.photo_id=OLD.id
    ))
)
BEGIN
  SELECT RAISE(ABORT, 'published photo requires alt');
END;
