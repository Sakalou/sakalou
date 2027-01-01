import { uploadPhoto } from '../../services/admin/uploadPhoto';
import { getStorage } from '../../storage';

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  if (Number(getHeader(event, 'content-length')) > 24000000)
    throw createError({ statusCode: 413, message: 'Слишком большой файл' });
  const parts = await readMultipartFormData(event);
  return uploadPhoto(getDb(event), getStorage(event), parts ?? []);
});
