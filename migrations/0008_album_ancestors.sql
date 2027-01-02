-- Дополняем существующие альбомы один раз. Старые позиции и подписи не меняются.
WITH RECURSIVE tree(album_id, source_id) AS (
  SELECT parent_id, id FROM albums WHERE parent_id IS NOT NULL
  UNION ALL
  SELECT a.parent_id, t.source_id FROM tree t JOIN albums a ON a.id = t.album_id
  WHERE a.parent_id IS NOT NULL
), missing AS (
  SELECT t.album_id, p.photo_id, min(p.created_at) AS added, min(p.sort_order) AS position
  FROM tree t JOIN album_photos p ON p.album_id = t.source_id
  WHERE NOT EXISTS (
    SELECT 1 FROM album_photos old WHERE old.album_id = t.album_id AND old.photo_id = p.photo_id
  )
  GROUP BY t.album_id, p.photo_id
), ends AS (
  SELECT album_id, max(sort_order) AS last_position FROM album_photos GROUP BY album_id
)
INSERT INTO album_photos (album_id, photo_id, sort_order)
SELECT m.album_id, m.photo_id, coalesce(e.last_position, 0) + 100 * row_number() OVER (
  PARTITION BY m.album_id ORDER BY m.added, m.position, m.photo_id
)
FROM missing m LEFT JOIN ends e ON e.album_id = m.album_id;
--> statement-breakpoint
-- Обходим сразу всю цепочку, независимо от PRAGMA recursive_triggers.
CREATE TRIGGER album_photos_add_ancestors
AFTER INSERT ON album_photos
BEGIN
  INSERT INTO album_photos (album_id, photo_id, sort_order)
  SELECT ancestor.id, NEW.photo_id,
    coalesce((SELECT max(sort_order) FROM album_photos WHERE album_id = ancestor.id), 0) + 100
  FROM (
    WITH RECURSIVE parents(id) AS (
      SELECT parent_id FROM albums WHERE id = NEW.album_id AND parent_id IS NOT NULL
      UNION
      SELECT a.parent_id FROM albums a JOIN parents p ON a.id = p.id WHERE a.parent_id IS NOT NULL
    )
    SELECT id FROM parents
  ) ancestor
  WHERE NOT EXISTS (
    SELECT 1 FROM album_photos WHERE album_id = ancestor.id AND photo_id = NEW.photo_id
  )
  ON CONFLICT(album_id, photo_id) DO NOTHING;
END;
--> statement-breakpoint
-- При переносе прежние подборки остаются. Вставки в нового родителя запустят триггер выше.
CREATE TRIGGER albums_copy_on_move
AFTER UPDATE OF parent_id ON albums
WHEN NEW.parent_id IS NOT NULL AND NEW.parent_id IS NOT OLD.parent_id
BEGIN
  INSERT INTO album_photos (album_id, photo_id, sort_order)
  SELECT NEW.parent_id, p.photo_id,
    coalesce((SELECT max(sort_order) FROM album_photos WHERE album_id = NEW.parent_id), 0)
      + 100 * row_number() OVER (ORDER BY p.sort_order, p.photo_id DESC)
  FROM album_photos p
  WHERE p.album_id = NEW.id AND NOT EXISTS (
    SELECT 1 FROM album_photos old WHERE old.album_id = NEW.parent_id AND old.photo_id = p.photo_id
  )
  ORDER BY p.sort_order, p.photo_id DESC;
END;
--> statement-breakpoint
CREATE TRIGGER album_photos_clear_cover
AFTER DELETE ON album_photos
BEGIN
  UPDATE albums SET cover_photo_id = NULL WHERE id = OLD.album_id AND cover_photo_id = OLD.photo_id;
END;
