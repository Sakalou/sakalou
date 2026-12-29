import { getMediaPhoto } from '../../../db/queries/media';

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  return getMediaPhoto(getDb(event), getRouterParam(event, 'id') ?? '');
});
