import { getEditorArticle } from '../../../db/queries/adminPosts';

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  return getEditorArticle(getDb(event), Number(getRouterParam(event, 'id')));
});
