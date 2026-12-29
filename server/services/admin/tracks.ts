import { mapGeometry } from '../ride';
import { gpxStart, gpxEnd } from '../../../shared/ride';
import { z } from 'zod';
import { createError } from 'h3';

import { maxPoints, maxSourceBytes, type EditorTrack } from '../../../shared/admin/tracks';
import type { Db } from '../../utils/db';
import type { TrackStorage } from '../../storage/tracks';
import { tracks } from '../../db/schema';

const positive = z.number().min(0).max(1e7);
const altitude = z.number().min(-12000).max(20000);

export const overrides = z
  .strictObject({
    distance: positive,
    ascent: positive,
    descent: positive,
    minAltitude: altitude,
    maxAltitude: altitude,
    avgSpeed: positive,
    movingSpeed: positive,
    maxSpeed: positive
  })
  .partial();

const metadata = z.object({
  date: z.iso.date().nullable(),
  distance: positive,
  ascent: positive.nullable(),
  descent: positive.nullable(),
  minAltitude: altitude.nullable(),
  maxAltitude: altitude.nullable(),
  timer: positive.nullable(),
  moving: positive.nullable(),
  maxSpeed: positive.nullable()
});

export async function uploadTrack(
  db: Db,
  storage: TrackStorage,
  form: FormData
): Promise<EditorTrack> {
  const source = form.get('source'),
    gpx = form.get('gpx'),
    raw = form.get('data');
  const invalid = createError({ statusCode: 422, message: 'Проверьте файл и данные трека.' });
  if (
    !source ||
    typeof source === 'string' ||
    !source.size ||
    source.size > maxSourceBytes ||
    !/^.{1,240}\.(fit|gpx)$/i.test(source.name) ||
    !gpx ||
    typeof gpx === 'string' ||
    !gpx.size ||
    gpx.size > maxSourceBytes ||
    typeof raw !== 'string' ||
    raw.length > 2048
  )
    throw invalid;
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw invalid;
  }
  const parsed = metadata.safeParse(json);
  if (!parsed.success) throw invalid;
  const fit = source.name.toLowerCase().endsWith('.fit');
  const head = fit ? await source.slice(8, 12).text() : await source.slice(0, 1024).text();
  if (
    (fit ? head !== '.FIT' : !/<(?:\w+:)?gpx[\s>]/.test(head)) ||
    !(await gpx.slice(0, 512).text()).startsWith(gpxStart) ||
    !(await gpx.slice(-128).text()).endsWith(gpxEnd)
  )
    throw invalid;
  const track = { id: crypto.randomUUID(), name: source.name, data: parsed.data };
  const geometry = form.get('line');
  let line: unknown;
  if (geometry === null) line = mapGeometry(await gpx.text());
  else {
    if (typeof geometry === 'string' || geometry.size > 4 * 1024 * 1024) throw invalid;
    try {
      line = JSON.parse(await geometry.text());
    } catch {
      throw invalid;
    }
  }
  if (!Array.isArray(line) || !line.length) throw invalid;
  let count = 0;
  for (const segment of line) {
    if (!Array.isArray(segment) || !segment.length) throw invalid;
    for (const point of segment) {
      if (
        ++count > maxPoints ||
        !Array.isArray(point) ||
        point.length !== 2 ||
        !Number.isFinite(point[0]) ||
        Math.abs(point[0]) > 90 ||
        !Number.isFinite(point[1]) ||
        Math.abs(point[1]) > 180
      )
        throw invalid;
    }
  }
  await storage.put(track.id, source, gpx, JSON.stringify(line));
  try {
    await db.insert(tracks).values(track);
  } catch (e) {
    // Потеря ответа D1 возможна и после записи. Не удаляем файлы при неопределённом результате.
    const row = await db.query.tracks.findFirst({ where: (t, { eq }) => eq(t.id, track.id) });
    if (!row) {
      await storage.remove(track.id);
      throw e;
    }
  }
  return track;
}
