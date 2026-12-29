import { changeAlbum } from '../../services/admin/media';

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  return changeAlbum(getDb(event), await readBody(event));
});
