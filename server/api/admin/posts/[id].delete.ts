import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { posts } from '../../../db/schema';

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const id = Number(getRouterParam(event, 'id'));
  const revision = z.uuid().safeParse(getHeader(event, 'x-editor-revision'));
  if (!Number.isSafeInteger(id) || id < 1 || !revision.success)
    throw createError({ statusCode: 400, message: 'Укажите черновик и его версию' });

  const [deleted] = await getDb(event)
    .delete(posts)
    .where(
      and(eq(posts.id, id), eq(posts.status, 'draft'), eq(posts.editorRevision, revision.data))
    )
    .returning({ id: posts.id });
  if (!deleted)
    throw createError({ statusCode: 409, message: 'Черновик изменён, опубликован или уже удалён' });
  return deleted;
});
