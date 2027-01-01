import { z } from 'zod';

import { listAdminPosts } from '../../../db/queries/adminPosts';

const filters = z.object({
  category: z.enum(CATEGORIES).default('rides'),
  status: z.enum(['all', 'draft', 'published', 'unpublished', 'changed']).default('all'),
  sort: z.enum(['updated', 'newest', 'oldest']).default('updated'),
  q: z.string().trim().max(250).default('')
});

export default defineEventHandler(async (event) => {
  await requireAdmin(event);

  const query = getQuery(event);
  const page = parsePage(query.page);
  const params = filters.safeParse(query);
  if (!page || !params.success)
    throw createError({ statusCode: 400, message: 'Проверьте параметры списка публикаций' });

  return listAdminPosts(getDb(event), { ...params.data, page });
});
