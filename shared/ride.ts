export type Coordinate = [number, number];
export type Geometry = Coordinate[][];

// В R2 редактор сохраняет GPX 1.1 в этом формате независимо от типа исходника.
export const gpxStart =
  '<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="sakalou.by" xmlns="http://www.topografix.com/GPX/1/1"><trk>';

export const gpxEnd = '</trk></gpx>';

// Убираем промежуточные точки в пределах 3 м от отрезка (Дуглас — Пекер).
export function simplify(points: Coordinate[]) {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  const pending: [number, number][] = [[0, points.length - 1]];
  while (pending.length) {
    const range = pending.pop();
    if (!range) break;
    const [first, last] = range;
    const a = points[first],
      b = points[last];
    if (!a || !b) continue;
    keep[first] = keep[last] = 1;
    const scale = Math.cos((a[0] * Math.PI) / 180);
    const x = (b[1] - a[1]) * scale,
      y = b[0] - a[0],
      length = x * x + y * y;
    let best = (3 / 111320) ** 2,
      index = -1;
    for (let i = first + 1; i < last; i++) {
      const p = points[i];
      if (!p) continue;
      const dx = (p[1] - a[1]) * scale,
        dy = p[0] - a[0];
      const t = length ? Math.min(1, Math.max(0, (dx * x + dy * y) / length)) : 0;
      const distance = (dx - t * x) ** 2 + (dy - t * y) ** 2;
      if (distance > best) {
        best = distance;
        index = i;
      }
    }
    if (index !== -1) pending.push([first, index], [index, last]);
  }
  return points
    .filter((_, i) => keep[i])
    .map(([lat, lon]): Coordinate => [Number(lat.toFixed(6)), Number(lon.toFixed(6))]);
}
