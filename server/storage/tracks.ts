import type { R2Bucket } from '@cloudflare/workers-types';
import type { H3Event } from 'h3';
import { createError } from 'h3';

export function trackStorage(bucket: R2Bucket) {
  const remove = (id: string) =>
    bucket.delete([id + '/original', id + '/track.gpx', id + '/line.json']);
  return {
    remove,
    async put(id: string, source: File, gpx: File, line: string) {
      try {
        await bucket.put(id + '/original', await source.arrayBuffer());
        await bucket.put(id + '/track.gpx', await gpx.arrayBuffer(), {
          httpMetadata: { contentType: 'application/gpx+xml' }
        });
        await bucket.put(id + '/line.json', line);
      } catch (error) {
        await remove(id);
        throw error;
      }
    },
    getGeometry: (id: string) => bucket.get(id + '/line.json'),
    getGpx: (id: string) => bucket.get(id + '/track.gpx')
  };
}

export type TrackStorage = ReturnType<typeof trackStorage>;

export function getTrackStorage(event: H3Event) {
  const bucket = (event.context.cloudflare?.env as { TRACKS?: R2Bucket } | undefined)?.TRACKS;
  if (!bucket) throw createError({ statusCode: 503, message: 'Хранилище треков недоступно.' });
  return trackStorage(bucket);
}
