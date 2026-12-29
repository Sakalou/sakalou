import { gpxStart, gpxEnd } from '../../../shared/ride';
import { SaxesParser } from 'saxes';

import type { Point } from '../../../shared/admin/tracks';
import { summarize } from './geometry';

export function parseGpx(xml: string) {
  const parser = new SaxesParser({ xmlns: true });
  const segments: Point[][] = [];
  const path: string[] = [];
  let text = '';
  let point: Point | undefined;
  const invalid = () => {
    throw Error('Некорректный формат GPX.');
  };
  parser.on('error', invalid);
  parser.on('doctype', invalid);
  parser.on('opentag', (tag) => {
    path.push(tag.local);
    text = '';
    const key = path.join('/');
    if (path.length === 1 && tag.local !== 'gpx') invalid();
    if (key === 'gpx/trk/trkseg' || key === 'gpx/rte') segments.push([]);
    if (key === 'gpx/trk/trkseg/trkpt' || key === 'gpx/rte/rtept') {
      const lat = tag.attributes.lat?.value.trim(),
        lon = tag.attributes.lon?.value.trim();
      if (!lat || !lon) invalid();
      point = [Number(lat), Number(lon), null, null];
    }
  });
  parser.on('text', (chunk) => {
    text += chunk;
  });
  parser.on('closetag', (tag) => {
    const parent = path.at(-2);
    if (point && (parent === 'trkpt' || parent === 'rtept')) {
      if (tag.local === 'ele' && text.trim()) point[2] = Number(text);
      if (tag.local === 'time' && text.trim()) point[3] = Date.parse(text.trim());
    }
    if (point && (tag.local === 'trkpt' || tag.local === 'rtept')) {
      segments.at(-1)?.push(point);
      point = undefined;
    }
    path.pop();
  });
  parser.write(xml).close();
  return { data: summarize(segments), segments };
}

export function exportGpx(segments: Point[][]) {
  const result = [gpxStart];
  for (const segment of segments) {
    if (!segment.length) continue;
    result.push('<trkseg>');
    for (const [lat, lon, height, time] of segment) {
      result.push(
        `<trkpt lat="${lat.toFixed(9)}" lon="${lon.toFixed(9)}">${height === null ? '' : '<ele>' + Number(height.toFixed(3)) + '</ele>'}${time === null ? '' : '<time>' + new Date(time).toISOString() + '</time>'}</trkpt>\n`
      );
    }
    result.push('</trkseg>');
  }
  result.push(gpxEnd);
  return result.join('');
}
