import { simplify } from '../../../shared/ride';
import { parseFit } from './fit';
import { parseGpx, exportGpx } from './gpx';
import type { TrackData } from '../../../shared/admin/tracks';

export type ImportResult = { data: TrackData; gpx: Blob; line: Blob } | { error: string };

self.onmessage = async ({ data: file }: MessageEvent<File>) => {
  try {
    const { data, segments } = file.name.toLowerCase().endsWith('.fit')
      ? parseFit(await file.arrayBuffer())
      : parseGpx(await file.text());
    const gpx = new Blob([exportGpx(segments)], { type: 'application/gpx+xml' });
    const geometry = segments
      .filter((s) => s.length)
      .map((s) => simplify(s.map(([lat, lon]) => [lat, lon])));
    const line = new Blob([JSON.stringify(geometry)], { type: 'application/json' });
    self.postMessage({ data, gpx, line } satisfies ImportResult);
  } catch (e) {
    self.postMessage({
      error: e instanceof Error ? e.message : 'Ошибка чтения файла.'
    } satisfies ImportResult);
  }
};
