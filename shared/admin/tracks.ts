export const maxTracks = 24;
export const maxSourceBytes = 20 * 1024 * 1024;
export const maxPoints = 100000;

export const metrics = {
  distance: ['Расстояние', 'км', 2],
  ascent: ['Общий подъём', 'м', 0],
  descent: ['Общий спуск', 'м', 0],
  minAltitude: ['Минимальная высота', 'м', 0],
  maxAltitude: ['Максимальная высота', 'м', 0],
  avgSpeed: ['Средняя скорость', 'км/ч', 1],
  movingSpeed: ['Средняя скорость движения', 'км/ч', 1],
  maxSpeed: ['Максимальная скорость', 'км/ч', 1]
} as const;

export type Metric = keyof typeof metrics;
export type Corrections = Partial<Record<Metric, number>>;

// Расстояние в км, время в секундах, высота в м, скорость в км/ч.
export interface TrackData {
  date: string | null;
  distance: number;
  ascent: number | null;
  descent: number | null;
  minAltitude: number | null;
  maxAltitude: number | null;
  timer: number | null;
  moving: number | null;
  maxSpeed: number | null;
}

export interface EditorTrack {
  id: string;
  name: string;
  data: TrackData;
}

export type Point = [lat: number, lon: number, elevation: number | null, timestamp: number | null];

export function totals(tracks: Pick<EditorTrack, 'data'>[]): Record<Metric, number | null> {
  const values = tracks.map((t) => t.data);

  function combine(key: keyof Omit<TrackData, 'date'>, op: 'min' | 'max' | 'sum' = 'sum') {
    const numbers = values.map((v) => v[key]);
    if (!numbers.length || !numbers.every((n) => n !== null)) return null;
    if (op === 'min') return Math.min(...numbers);
    if (op === 'max') return Math.max(...numbers);
    return numbers.reduce((a, b) => a + b, 0);
  }

  const distance = combine('distance');
  const speed = (time: number | null) =>
    time && distance !== null ? (distance * 3600) / time : null;
  return {
    distance,
    ascent: combine('ascent'),
    descent: combine('descent'),
    minAltitude: combine('minAltitude', 'min'),
    maxAltitude: combine('maxAltitude', 'max'),
    maxSpeed: combine('maxSpeed', 'max'),
    avgSpeed: speed(combine('timer')),
    movingSpeed: speed(combine('moving'))
  };
}
