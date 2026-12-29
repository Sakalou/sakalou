import { simplify } from '../shared/ride';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Encoder } from '@garmin/fitsdk';

import { parseFit } from '../app/features/track-import/fit';
import { parseGpx, exportGpx } from '../app/features/track-import/gpx';
import { totals } from '../shared/admin/tracks';

test('FIT использует таймер, местную дату и итоги устройства, включая скорость без координат', () => {
  const encoder = new Encoder();
  const start = new Date('2026-06-15T22:00:00Z');
  const time = (seconds: number) => new Date(+start + seconds * 1000);
  const write = (mesgNum: number, fields: Record<string, number | Date | string>) =>
    encoder.writeMesg({ mesgNum, ...fields });
  write(0, { type: 'activity', timeCreated: start });
  for (const sec of [0, 1, 2, 3, 10, 11]) {
    write(20, {
      timestamp: time(sec),
      enhancedSpeed: sec === 2 ? 0.2 : 1,
      enhancedAltitude: 100 + sec,
      ...(sec === 1 ? {} : { positionLat: 123456, positionLong: 234567 + sec })
    });
  }
  write(21, { event: 'timer', eventType: 'stop', timestamp: time(3) });
  write(21, { event: 'timer', eventType: 'start', timestamp: time(10) });
  write(18, {
    startTime: start,
    totalDistance: 10,
    totalAscent: 22,
    totalDescent: 11,
    totalTimerTime: 4,
    enhancedMaxSpeed: 5
  });
  write(34, {
    timestamp: time(11),
    localTimestamp: (+time(11) - Date.UTC(1989, 11, 31)) / 1000 + 14400
  });
  const bytes = Uint8Array.from(encoder.close());
  const { data, segments } = parseFit(bytes.buffer);
  assert.deepEqual(data, {
    date: '2026-06-16',
    distance: 0.01,
    ascent: 22,
    descent: 11,
    minAltitude: 100,
    maxAltitude: 111,
    timer: 4,
    moving: 3,
    maxSpeed: 18
  });
  assert.deepEqual(
    segments.map((s) => s.length),
    [3, 2]
  );
  assert.throws(() => parseFit(bytes.slice(0, -2).buffer));
});

test('GPX сохраняет разрывы, время и высоты, пропускает расширения и не соединяет дни', () => {
  const gpx = exportGpx([
    [
      [50, 20, 1, 1000],
      [50, 20.001, 11, 11000]
    ],
    [
      [10, 1, 111, 200000],
      [10, 1.001, 91, 220000]
    ]
  ]);
  const { data, segments } = parseGpx(
    gpx.replace('<trk>', '<trk><extensions><name>Test</name></extensions>')
  );
  assert.equal(segments.length, 2);
  assert.equal(data.timer, 30);
  assert.equal(data.ascent, 10);
  assert.equal(data.descent, 20);
  assert.ok(data.distance > 0.17 && data.distance < 0.19);
  assert.equal(exportGpx(segments), gpx);
  const other = { ...data, distance: 2, timer: 600, moving: 500 };
  const stats = totals([
    { id: '1', name: 'a', data },
    { id: '2', name: 'b', data: other }
  ]);
  assert.equal(stats.avgSpeed, ((2 + data.distance) * 3600) / 630);
  assert.equal(stats.movingSpeed, ((2 + data.distance) * 3600) / 530);
});

test('Маршрут без высоты и времени не получает выдуманные показатели', () => {
  const { data } = parseGpx(
    '<gpx><rte><rtept lat="0" lon="0"/><rtept lat="0" lon="1"/></rte></gpx>'
  );
  assert.equal(data.ascent, null);
  assert.equal(data.date, null);
  assert.equal(data.timer, null);
  assert.equal(data.maxSpeed, null);
  assert.throws(() => parseGpx('<gpx/>'));
  assert.throws(() => parseGpx('<gpx><trk><trkseg><trkpt lat="91" lon="0"/></trkseg></trk></gpx>'));
  assert.throws(() => parseGpx('<!DOCTYPE gpx><gpx/>'));
});

test('Карта сохраняет повороты и концы линии, не изменяя исходные точки', () => {
  const points: [number, number][] = [
    [50, 20],
    [50, 20.001],
    [50, 20.002],
    [50.001, 20.002],
    [50.002, 20.002]
  ];
  assert.deepEqual(simplify(points), [
    [50, 20],
    [50, 20.002],
    [50.002, 20.002]
  ]);
  assert.equal(points.length, 5);
});
