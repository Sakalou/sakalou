import { previewRemoval } from '../../../services/admin/media';

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  return previewRemoval(getDb(event), await readBody(event));
});
