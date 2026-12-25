-- A photo can enter the trash between preflight checks and a D1 batch.
CREATE TRIGGER post_versions_live_photo_insert
BEFORE INSERT ON post_versions
WHEN EXISTS (SELECT 1 FROM photos WHERE id = NEW.cover_photo_id AND deleted_at IS NOT NULL)
BEGIN
  SELECT RAISE(ABORT, 'photo in trash');
END;
--> statement-breakpoint
CREATE TRIGGER post_versions_live_photo_update
BEFORE UPDATE OF cover_photo_id ON post_versions
WHEN EXISTS (SELECT 1 FROM photos WHERE id = NEW.cover_photo_id AND deleted_at IS NOT NULL)
BEGIN
  SELECT RAISE(ABORT, 'photo in trash');
END;
--> statement-breakpoint
CREATE TRIGGER post_photo_usages_live_photo_insert
BEFORE INSERT ON post_photo_usages
WHEN EXISTS (SELECT 1 FROM photos WHERE id = NEW.photo_id AND deleted_at IS NOT NULL)
BEGIN
  SELECT RAISE(ABORT, 'photo in trash');
END;
--> statement-breakpoint
CREATE TRIGGER post_photo_usages_live_photo_update
BEFORE UPDATE OF photo_id ON post_photo_usages
WHEN EXISTS (SELECT 1 FROM photos WHERE id = NEW.photo_id AND deleted_at IS NOT NULL)
BEGIN
  SELECT RAISE(ABORT, 'photo in trash');
END;
--> statement-breakpoint
CREATE TRIGGER album_photos_live_photo_insert
BEFORE INSERT ON album_photos
WHEN EXISTS (SELECT 1 FROM photos WHERE id = NEW.photo_id AND deleted_at IS NOT NULL)
BEGIN
  SELECT RAISE(ABORT, 'photo in trash');
END;
--> statement-breakpoint
CREATE TRIGGER album_photos_live_photo_update
BEFORE UPDATE OF photo_id ON album_photos
WHEN EXISTS (SELECT 1 FROM photos WHERE id = NEW.photo_id AND deleted_at IS NOT NULL)
BEGIN
  SELECT RAISE(ABORT, 'photo in trash');
END;
--> statement-breakpoint
CREATE TRIGGER albums_live_photo_insert
BEFORE INSERT ON albums
WHEN EXISTS (SELECT 1 FROM photos WHERE id = NEW.cover_photo_id AND deleted_at IS NOT NULL)
BEGIN
  SELECT RAISE(ABORT, 'photo in trash');
END;
--> statement-breakpoint
CREATE TRIGGER albums_live_photo_update
BEFORE UPDATE OF cover_photo_id ON albums
WHEN EXISTS (SELECT 1 FROM photos WHERE id = NEW.cover_photo_id AND deleted_at IS NOT NULL)
BEGIN
  SELECT RAISE(ABORT, 'photo in trash');
END;
