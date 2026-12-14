export default defineEventHandler((event) => {
  const { hostname, pathname } = getRequestURL(event);
  if (hostname.endsWith('.workers.dev') || pathname.startsWith('/api/')) {
    setResponseHeader(event, 'X-Robots-Tag', 'noindex');
  }
});
