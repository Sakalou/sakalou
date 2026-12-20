import { desc, eq, isNotNull, and } from 'drizzle-orm';
import { posts } from '../../../db/schema';
export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  return getDb(event)
    .select({
      id: posts.id,
      title: posts.title,
      category: posts.category,
      slug: posts.slug,
      date: posts.date
    })
    .from(posts)
    .where(and(eq(posts.status, 'draft'), isNotNull(posts.editorRevision)))
    .orderBy(desc(posts.updatedAt));
});
