import { createError } from 'h3';
import { simplify, gpxStart, gpxEnd, type Coordinate, type Geometry } from '../../shared/ride';
import type { TrackStorage } from '../storage/tracks';

// Только для нормализованного track.gpx, не для произвольного XML.
export function mapGeometry(xml: string): Geometry {
  const segments: Geometry = [];
  for (const segment of xml.matchAll(/<trkseg>([\s\S]*?)<\/trkseg>/g)) {
    const line: Coordinate[] = [];
    for (const [, lat, lng] of (segment[1] ?? '').matchAll(
      /<trkpt lat="(-?[\d.]+)" lon="(-?[\d.]+)">/g
    )) {
      if (Math.abs(Number(lat)) <= 90 && Math.abs(Number(lng)) <= 180)
        line.push([Number(lat), Number(lng)]);
    }
    if (line.length) segments.push(simplify(line));
  }
  return segments;
}

export async function rideGeometry(storage: TrackStorage, ids: string[]) {
  const lines: Geometry = [];
  for (const id of ids) {
    const cached = await storage.getGeometry(id);
    if (cached) {
      lines.push(...(await cached.json<Geometry>()));
      continue;
    }
    // Треки, загруженные до появления карты.
    const gpx = await storage.getGpx(id);
    if (!gpx) throw missing();
    lines.push(...mapGeometry(await gpx.text()));
  }
  if (!lines.length) throw missing();
  return lines;
}

const missing = () => createError({ statusCode: 503, message: 'Трек временно недоступен.' });

export async function rideDownload(storage: TrackStorage, ids: string[]) {
  const first = ids[0];
  if (!first) throw createError({ statusCode: 404 });
  const object = await storage.getGpx(first);
  if (!object) throw missing();
  if (ids.length === 1) return object.body;
  // Отдаём участки в порядке версии. У внутренних файлов отбрасываем
  // фиксированные ASCII-границы документа, оставляя все trkseg.
  let index = 0;
  let reader = object.body.getReader();
  let offset = 0;
  let end = object.size - gpxEnd.length;
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      while (true) {
        const { done, value } = await reader.read();
        if (!done) {
          const from = Math.max(0, (index ? gpxStart.length : 0) - offset);
          const to = Math.min(value.byteLength, end - offset);
          offset += value.byteLength;
          if (to <= from) continue;
          controller.enqueue(value.subarray(from, to));
          return;
        }
        reader.releaseLock();
        const id = ids[++index];
        if (!id) {
          controller.close();
          return;
        }
        const file = await storage.getGpx(id);
        if (!file) throw missing();
        reader = file.body.getReader();
        offset = 0;
        end = file.size - (index === ids.length - 1 ? 0 : gpxEnd.length);
      }
    },
    cancel() {
      return reader.cancel();
    }
  });
}
