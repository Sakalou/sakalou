import { and, desc, isNull, like } from 'drizzle-orm';
import { photos } from '../../db/schema';
import { loadPhotos } from '../../db/queries/photos';
export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const db = getDb(event);
  const { q, offset } = getQuery(event);
  const rows = await db
    .select({ id: photos.id })
    .from(photos)
    .where(
      and(
        isNull(photos.deletedAt),
        q ? like(photos.alt, '%' + String(q).slice(0, 120) + '%') : undefined
      )
    )
    .orderBy(desc(photos.createdAt), desc(photos.id))
    .limit(24)
    .offset(Math.max(0, Number(offset) || 0));
  const map = await loadPhotos(db, new Set(rows.map((r) => r.id)));
  return rows.flatMap((r) => map[r.id] ?? []);
});
