import { Decoder, Stream } from '@garmin/fitsdk';
import type { Point } from '../../../shared/admin/tracks';
import { summarize } from './geometry';

function millis(value: Date | number | 'min' | undefined) {
  if (value === undefined || value === 'min') return null;
  return typeof value === 'number' ? Date.UTC(1989, 11, 31) + value * 1000 : value.getTime();
}

export function parseFit(buffer: ArrayBuffer) {
  const decoder = new Decoder(Stream.fromArrayBuffer(buffer));
  if (!decoder.isFIT() || !decoder.checkIntegrity()) throw Error('Повреждённый или неполный FIT.');
  const { messages, errors } = decoder.read();
  const session = messages.sessionMesgs?.[0];
  if (errors.length || !session) throw Error('Не удалось прочитать активность FIT.');
  if (messages.sessionMesgs?.length !== 1)
    throw Error('Разделите FIT с несколькими активностями на отдельные файлы.');
  const segments: Point[][] = [];
  let part: Point[] = [];
  const pauses = (messages.eventMesgs ?? [])
    .filter((e) => e.event === 'timer' && e.eventType?.toString().startsWith('stop'))
    .map((e) => millis(e.timestamp) ?? Infinity);
  let pause = 0;
  let previous: number | null = null,
    moving = 0,
    hasSpeed = false;
  let low = Infinity,
    high = -Infinity,
    peak = 0;
  const semicircle = 180 / 2 ** 31;
  for (const r of messages.recordMesgs ?? []) {
    const time = millis(r.timestamp);
    const v = r.enhancedSpeed ?? r.speed;
    const height = r.enhancedAltitude ?? r.altitude ?? null;
    if (height !== null) {
      low = Math.min(low, height);
      high = Math.max(high, height);
    }
    if (time !== null) {
      while ((pauses[pause] ?? Infinity) < time) {
        pause++;
        previous = null;
        part = [];
      }
      if (v !== undefined) {
        hasSpeed = true;
        peak = Math.max(peak, v);
        if (previous !== null && time > previous && v >= 0.3) moving += (time - previous) / 1000;
      }
      previous = time;
    }
    if (r.positionLat === undefined || r.positionLong === undefined) continue;
    if (!part.length) segments.push(part);
    part.push([r.positionLat * semicircle, r.positionLong * semicircle, height, time]);
  }
  const data = summarize(segments);
  const activity = messages.activityMesgs?.[0];
  const local = millis(activity?.localTimestamp),
    utc = millis(activity?.timestamp),
    start = millis(session.startTime);
  if (start !== null) {
    const offset = local !== null && utc !== null ? local - utc : 0;
    data.date = new Date(start + offset).toISOString().slice(0, 10);
  }
  if (session.totalDistance !== undefined) data.distance = session.totalDistance / 1000;
  data.timer = session.totalTimerTime ?? data.timer;
  data.moving = session.totalMovingTime ?? (hasSpeed ? moving : data.moving);
  data.ascent = session.totalAscent ?? data.ascent;
  data.descent = session.totalDescent ?? data.descent;
  data.minAltitude = low;
  data.maxAltitude = high;
  if (!Number.isFinite(low)) data.minAltitude = data.maxAltitude = null;
  const max = session.enhancedMaxSpeed ?? session.maxSpeed ?? (hasSpeed ? peak : undefined);
  if (max !== undefined) data.maxSpeed = max * 3.6;
  return { data, segments };
}
