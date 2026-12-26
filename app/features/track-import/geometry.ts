import { maxPoints, type Point, type TrackData } from '../../../shared/admin/tracks';

function checkPoint([lat, lon, height, time]: Point) {
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    Math.abs(lat) > 90 ||
    Math.abs(lon) > 180 ||
    (height !== null && !Number.isFinite(height)) ||
    (time !== null && !Number.isFinite(time))
  )
    throw Error('Некорректная точка трека.');
}

function meters(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((a[0] - b[0]) * rad) / 2) ** 2 +
    Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(((a[1] - b[1]) * rad) / 2) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

// Для GPX длительность и скорость можно оценить только по точкам с временем.
// Через границы сегментов не проводим прямые и не добавляем время остановки.
export function summarize(segments: Point[][]): TrackData {
  let distance = 0,
    timer = 0,
    moving = 0,
    ascent = 0,
    descent = 0,
    maxSpeed = 0;
  let count = 0,
    timed = true,
    hasElevation = false;
  let minAltitude = Infinity,
    maxAltitude = -Infinity,
    date: string | null = null;
  for (const segment of segments) {
    let previous: Point | undefined;
    let anchor: number | null = null;
    let direction = 0;
    let extreme = 0;
    for (const point of segment) {
      if (++count > maxPoints) throw Error('В файле больше 100 000 точек. Разделите его на части.');
      checkPoint(point);
      const [, , height, time] = point;
      if (time !== null) date ??= new Date(time).toISOString().slice(0, 10);
      if (height !== null) {
        minAltitude = Math.min(height, minAltitude);
        maxAltitude = Math.max(height, maxAltitude);
        // Не суммируем каждое колебание высоты на несколько сантиметров.
        if (anchor !== null) {
          hasElevation = true;
          // Фиксируем экстремум после разворота на метр, чтобы не терять
          // вершины между отсчётами. В конце сегмента учитываем остаток.
          if (direction === 0) {
            if (Math.abs(height - anchor) >= 1) {
              direction = Math.sign(height - anchor);
              extreme = height;
            }
          } else if (direction * (height - extreme) > 0) extreme = height;
          else if (direction * (extreme - height) >= 1) {
            ascent += Math.max(0, extreme - anchor);
            descent += Math.max(0, anchor - extreme);
            anchor = extreme;
            extreme = height;
            direction = -direction;
          }
        } else anchor = height;
      }
      if (previous) {
        const length = meters(previous, point);
        distance += length;
        if (previous[3] !== null && time !== null && time > previous[3]) {
          const seconds = (time - previous[3]) / 1000;
          timer += seconds;
          const speed = length / seconds;
          if (speed >= 0.3) moving += seconds;
          maxSpeed = Math.max(maxSpeed, speed * 3.6);
        } else timed = false;
      }
      previous = point;
    }
    if (direction && anchor !== null) {
      ascent += Math.max(0, extreme - anchor);
      descent += Math.max(0, anchor - extreme);
    }
  }
  if (!segments.some((s) => s.length >= 2)) throw Error('Не найден трек с координатами.');
  return {
    distance: distance / 1000,
    date,
    ascent: hasElevation ? ascent : null,
    descent: hasElevation ? descent : null,
    minAltitude: Number.isFinite(minAltitude) ? minAltitude : null,
    maxAltitude: Number.isFinite(maxAltitude) ? maxAltitude : null,
    timer: timed ? timer : null,
    moving: timed ? moving : null,
    maxSpeed: timed ? maxSpeed : null
  };
}
