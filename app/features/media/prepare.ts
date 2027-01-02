import { rgbaToThumbHash } from 'thumbhash';
import exifr from 'exifr';

// exifr 7.1.3 отклоняет ftyp длиннее 50 байт, в том числе HEIC с iPhone (52 байта).
class ExtendedHeicParser extends exifr.fileParsers.get('heic') {
  static canHandle(file: DataView) {
    if (file.byteLength < 52) return false;

    const size = file.getUint32(0);
    return (
      size > 50 &&
      size % 4 === 0 &&
      size <= file.byteLength &&
      file.getUint32(4) === 0x66747970 && // ftyp
      file.getUint32(8) === 0x68656963 // heic
    );
  }
}

exifr.fileParsers.set('extendedHeic', ExtendedHeicParser);

// Canvas рисует в sRGB, но некоторые браузеры добавляют ICCP даже к непрозрачному кадру.
// Для R2 оставляем только сжатый кадр без повторного кодирования.
async function imageOnly(blob: Blob) {
  const buffer = await blob.arrayBuffer();
  const view = new DataView(buffer);
  for (let i = 12; i + 8 <= buffer.byteLength;) {
    const tag = view.getUint32(i);
    const size = view.getUint32(i + 4, true);
    const end = i + 8 + size + (size % 2);
    if (end > buffer.byteLength) break;
    if (tag === 0x56503820 || tag === 0x5650384c) {
      // VP8 или VP8L
      const header = buffer.slice(0, 12);
      new DataView(header).setUint32(4, end - i + 4, true);
      return new Blob([header, buffer.slice(i, end)], { type: 'image/webp' });
    }
    i = end;
  }
  throw Error('Кодировщик не вернул кадр WebP.');
}

async function decode(file: File) {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    if (!/\.hei[cf]$/i.test(file.name) && !/^image\/hei[cf]/i.test(file.type))
      throw Error('Не удалось декодировать фотографию.');
    const { heicTo } = await import('heic-to');
    return heicTo({ blob: file, type: 'bitmap' });
  }
}

export async function readMetadata(file: File | Uint8Array) {
  const tags: {
    errors?: unknown[];
    latitude?: number;
    longitude?: number;
    DateTimeOriginal?: string;
    OffsetTimeOriginal?: string;
  } =
    (await exifr
      .parse(file, { reviveValues: false })
      .catch((error: unknown) => ({ errors: [error] }))) ?? {};
  const location =
    Number.isFinite(tags.latitude) && Number.isFinite(tags.longitude)
      ? [tags.latitude, tags.longitude]
      : null;
  const date =
    typeof tags.DateTimeOriginal === 'string' &&
    tags.DateTimeOriginal.replace(/^(\d{4}):(\d\d):(\d\d) /, '$1-$2-$3T');
  const time = date && tags.OffsetTimeOriginal ? Date.parse(date + tags.OffsetTimeOriginal) : NaN;
  const wallTime = date ? Date.parse(date + 'Z') : NaN;
  return {
    readError: !!tags.errors?.length,
    location,
    takenAt: Number.isFinite(time) ? new Date(time).toISOString() : null,
    wallTime: Number.isFinite(wallTime) ? wallTime : Infinity
  };
}

type Metadata = Awaited<ReturnType<typeof readMetadata>>;

export function byCaptureTime(items: { meta: Metadata }[]) {
  // При неполном EXIF сравниваем показания часов камер без догадок о часовом поясе.
  const utc = items.every(({ meta }) => meta.takenAt || !Number.isFinite(meta.wallTime));

  function timestamp(meta: Metadata) {
    return utc && meta.takenAt ? Date.parse(meta.takenAt) : meta.wallTime;
  }

  return (a: { meta: Metadata }, b: { meta: Metadata }) => timestamp(a.meta) - timestamp(b.meta);
}

export async function preparePhoto(
  file: File,
  { location, takenAt }: Metadata,
  options: { visible: boolean; uploadId: string; albumId?: string; before?: string }
) {
  const image = await decode(file);
  const canvas = document.createElement('canvas');
  try {
    const longest = Math.max(image.width, image.height);
    const form = new FormData();
    for (const size of new Set(
      [100, 400, 800, 1280, 2048, 3200].map((n) => Math.min(n, longest))
    )) {
      canvas.width = Math.max(1, Math.round((image.width * size) / longest));
      canvas.height = Math.max(1, Math.round((image.height * size) / longest));
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) throw Error('Браузер не поддерживает Canvas');
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      if (size <= 100) {
        const hash = rgbaToThumbHash(
          canvas.width,
          canvas.height,
          ctx.getImageData(0, 0, canvas.width, canvas.height).data
        );
        form.set(
          'meta',
          JSON.stringify({
            ...options,
            location,
            takenAt,
            thumbhash: btoa(String.fromCharCode(...hash))
          })
        );
        if (longest > 100) continue;
      }
      let blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/webp', 0.82)
      );
      if (!blob || blob.type !== 'image/webp') {
        const { default: encode } = await import('@jsquash/webp/encode.js');
        blob = new Blob(
          [await encode(ctx.getImageData(0, 0, canvas.width, canvas.height), { quality: 82 })],
          { type: 'image/webp' }
        );
      }
      form.append('image', await imageOnly(blob), size + '.webp');
    }
    return form;
  } finally {
    image.close();
    canvas.width = 0;
    canvas.height = 0;
  }
}
