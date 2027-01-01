import { listAlbums } from '../../db/queries/media';

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  return listAlbums(getDb(event), getQuery(event).covers === '1');
});
