import { listPublishedPosts, publishedPage } from '~~/server/db/queries/posts';

export default defineEventHandler((event) => {
  const { category, limit, page } = getQuery(event);

  if (category !== undefined && !isCategory(category)) {
    throw createError({ statusCode: 400, message: 'Неизвестная категория' });
  }

  if (page !== undefined) {
    const number = parsePage(page);
    if (!category || !number || limit !== undefined)
      throw createError({
        statusCode: 400,
        message: 'Для пагинации укажите раздел и номер страницы без limit'
      });

    return publishedPage(getDb(event), category, number);
  }

  const max = limit === undefined ? undefined : Number(limit);

  if (max !== undefined && !(Number.isInteger(max) && max > 0 && max <= 100)) {
    throw createError({ statusCode: 400, message: 'limit должен быть от 1 до 100' });
  }

  return listPublishedPosts(getDb(event), { category, limit: max });
});
