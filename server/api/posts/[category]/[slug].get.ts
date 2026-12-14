import { findPublishedPostBySlug } from '~~/server/db/queries/posts';

export default defineEventHandler(async (event) => {
  const { category, slug } = getRouterParams(event);

  if (!isCategory(category) || !slug) {
    throw createError({ statusCode: 404, message: 'Статья не найдена' });
  }

  const post = await findPublishedPostBySlug(getDb(event), category, slug);

  if (!post) throw createError({ statusCode: 404, message: 'Статья не найдена' });

  return post;
});
