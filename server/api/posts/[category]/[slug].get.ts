export default defineEventHandler(async (event) => {
  const { category, slug } = getRouterParams(event);

  if (!isCategory(category) || !slug) {
    throw createError({ statusCode: 404, message: 'Статья не найдена' });
  }

  const post = await findPost(useDb(event), category, slug);

  if (!post) throw createError({ statusCode: 404, message: 'Статья не найдена' });

  return post;
});
