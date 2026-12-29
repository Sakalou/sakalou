import { saveArticle } from '../../../services/admin/posts';

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  return saveArticle(getDb(event), await readBody(event));
});
