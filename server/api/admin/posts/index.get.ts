import { listAdminPosts } from '../../../db/queries/adminPosts';

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  return listAdminPosts(getDb(event));
});
