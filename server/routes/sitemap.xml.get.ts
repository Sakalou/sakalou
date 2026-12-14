import { listPublishedPostUrls } from '~~/server/db/queries/posts';

export default defineEventHandler(async (event) => {
  const { siteUrl } = useRuntimeConfig(event).public;
  const posts = await listPublishedPostUrls(getDb(event));
  const paths = [
    '/',
    ...CATEGORIES.map((category) => `/${category}`),
    ...posts.map(({ category, slug }) => `/${category}/${encodeURIComponent(slug)}`)
  ];
  const entries = paths.map((path) => {
    const url = new URL(path, siteUrl).href
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;');
    return `  <url><loc>${url}</loc></url>`;
  });

  setResponseHeader(event, 'Content-Type', 'application/xml; charset=utf-8');
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries,
    '</urlset>'
  ].join('\n');
});
