import { publishedTrackIds } from '../db/queries/posts';
import { rideGeometry, rideDownload } from '../services/ride';
import { getTrackStorage } from '../storage/tracks';

export function trackResource(category: Category) {
  return defineEventHandler(async (event) => {
    setResponseHeaders(event, {
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff'
    });
    const { slug, resource } = getRouterParams(event);
    if (!slug || !/^[a-z0-9-]+$/.test(slug) || (resource !== 'geometry' && resource !== 'gpx'))
      throw createError({ statusCode: 404 });
    const ids = await publishedTrackIds(getDb(event), category, slug);
    if (!ids.length) throw createError({ statusCode: 404, message: 'Трек не найден' });
    const storage = getTrackStorage(event);
    if (resource === 'geometry') return rideGeometry(storage, ids);
    const result = await rideDownload(storage, ids);
    setResponseHeaders(event, {
      'Content-Type': 'application/gpx+xml',
      'Content-Disposition': 'attachment; filename="' + slug + '.gpx"'
    });
    return result;
  });
}
