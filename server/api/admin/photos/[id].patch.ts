import { changePhoto } from '../../../services/admin/media';

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  return changePhoto(getDb(event), getRouterParam(event, 'id') ?? '', await readBody(event));
});
