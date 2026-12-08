import { and, desc, eq } from 'drizzle-orm';

export default defineEventHandler(async (event) => {
  const { category } = getQuery(event);
  const db = useDb(event);

  return db
    .select({
      category: schema.posts.category,
      slug: schema.posts.slug,
      title: schema.posts.title,
      description: schema.posts.description,
      date: schema.posts.date,
      cover: schema.posts.cover
    })
    .from(schema.posts)
    .where(
      and(
        eq(schema.posts.status, 'published'),
        category === 'rides' || category === 'blog'
          ? eq(schema.posts.category, category)
          : undefined
      )
    )
    .orderBy(desc(schema.posts.date));
});
