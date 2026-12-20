import { getStorage } from '../../storage';

export default defineEventHandler(async (event) => {
  assertMethod(event, ['GET', 'HEAD']);
  const key = getRouterParam(event, 'path');
  if (!key || !/^photos\/[\w-]+\/(?:v\d+\/)?\d+\.webp$/.test(key)) {
    throw createError({ statusCode: 404, message: 'Файл не найден' });
  }

  const storage = getStorage(event);
  const file = event.method === 'HEAD' ? await storage.head(key) : await storage.get(key);
  if (!file) throw createError({ statusCode: 404, message: 'Файл не найден' });

  setResponseHeaders(event, {
    'Content-Type': file.contentType,
    'Content-Length': file.size,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
    ETag: file.etag
  });
  return 'body' in file ? file.body : '';
});
