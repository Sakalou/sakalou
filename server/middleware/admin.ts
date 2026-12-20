export default defineEventHandler(async (event) => {
  if (/^\/admin(?:\/|$)/i.test(getRequestURL(event).pathname)) await requireAdmin(event);
});
