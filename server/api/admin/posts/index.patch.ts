import { changePublication } from '../../../services/admin/posts';

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  return changePublication(getDb(event), await readBody(event));
});
