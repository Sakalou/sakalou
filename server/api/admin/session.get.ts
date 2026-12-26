export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  return sendNoContent(event);
});
