import { and, eq, isNotNull } from 'drizzle-orm';
import { posts } from '../../../db/schema';
import { photoIds } from '../../../../shared/admin/article';
import { loadPhotos } from '../../../db/queries/photos';
export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const db = getDb(event);
  const [row] = await db
    .select()
    .from(posts)
    .where(
      and(
        eq(posts.id, Number(getRouterParam(event, 'id'))),
        eq(posts.status, 'draft'),
        isNotNull(posts.editorRevision)
      )
    )
    .limit(1);
  if (!row) throw createError({ statusCode: 404, message: 'Черновик не найден' });
  if (row.slug === 'draft-' + row.editorRevision) row.slug = '';
  const ids = new Set(photoIds(row.body));
  if (row.coverPhotoId) ids.add(row.coverPhotoId);
  return { article: row, photos: await loadPhotos(db, ids) };
});
