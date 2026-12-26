import { getTrackStorage } from '../../../storage/tracks';
import { uploadTrack } from '../../../services/admin/tracks';
import { maxSourceBytes } from '../../../../shared/admin/tracks';

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  if (Number(getHeader(event, 'content-length')) > 2 * maxSourceBytes + 4 * 1024 * 1024 + 16384)
    throw createError({ statusCode: 413, message: 'Слишком большой файл.' });
  return uploadTrack(getDb(event), getTrackStorage(event), await readFormData(event));
});
