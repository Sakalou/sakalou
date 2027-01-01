import { and, eq } from 'drizzle-orm';

import { posts } from '../../db/schema';

export default defineEventHandler(async (event) => {
  await requireAdmin(event);

  const { category, slug } = getQuery(event);
  if (!isCategory(category) || typeof slug !== 'string' || !slug)
    throw createError({ statusCode: 400, message: 'Укажите раздел и адрес статьи' });

  const [post] = await getDb(event)
    .select({ id: posts.id })
    .from(posts)
    .where(and(eq(posts.category, category), eq(posts.slug, slug), eq(posts.status, 'published')))
    .limit(1);

  if (!post) throw createError({ statusCode: 404, message: 'Статья не найдена' });

  return sendRedirect(event, `/admin/new?draft=${post.id}`);
});
