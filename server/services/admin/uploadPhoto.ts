import { createError } from 'h3';
import { z } from 'zod';

import type { Storage } from '../../storage';
import type { Db } from '../../utils/db';
import { photos, photoVariants } from '../../db/schema';
import { loadPhotos } from '../../db/queries/photos';
import { attachUpload } from './media';

const meta = z.object({
  alt: z.string().trim().max(500).default(''),
  albumId: z.string().min(1).max(150).optional(),
  uploadId: z.uuid().optional(),
  before: z.string().max(150).optional(),
  thumbhash: z.string().base64().max(100).min(12),
  takenAt: z.iso.datetime().nullable(),
  location: z.tuple([z.number().min(-90).max(90), z.number().min(-180).max(180)]).nullable(),
  visible: z.boolean()
});

const invalid = (message = 'Не удалось проверить размеры WebP.') =>
  createError({ statusCode: 422, message, data: { message } });

// Поддерживаем статический WebP без EXIF, XMP, ICC и анимации.
function dimensions(data: Buffer) {
  if (
    data.length < 30 ||
    data.toString('ascii', 0, 4) !== 'RIFF' ||
    data.toString('ascii', 8, 12) !== 'WEBP' ||
    data.readUInt32LE(4) !== data.length - 8
  )
    throw invalid();
  for (let i = 12; i + 8 <= data.length;) {
    const tag = data.toString('ascii', i, i + 4);
    const size = data.readUInt32LE(i + 4);
    const pos = i + 8;
    i = pos + size + (size % 2);
    if (i > data.length) throw invalid();
    if (i !== data.length) throw invalid('Лишний блок WebP ' + tag);
    if (tag === 'VP8 ' && size >= 10 && data.readUIntLE(pos + 3, 3) === 0x2a019d)
      return {
        width: data.readUInt16LE(pos + 6) & 16383,
        height: data.readUInt16LE(pos + 8) & 16383
      };
    if (tag === 'VP8L' && size >= 5 && data[pos] === 47) {
      const bits = data.readUInt32LE(pos + 1);
      return { width: (bits & 16383) + 1, height: ((bits >>> 14) & 16383) + 1 };
    }
    throw invalid();
  }
  throw invalid();
}

export async function uploadPhoto(
  db: Db,
  storage: Storage,
  parts: { name?: string; data: Buffer }[]
) {
  const raw = parts.find((p) => p.name === 'meta')?.data.toString();
  if (!raw) throw invalid('Нет сведений о фотографии.');
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw invalid('Не удалось прочитать сведения о фотографии.');
  }
  const parsed = meta.safeParse(value);
  if (!parsed.success)
    throw invalid(
      'Проверьте метаданные фотографии (' + parsed.error.issues[0]?.path.join('.') + ').'
    );
  const { alt, thumbhash, takenAt, location, visible } = parsed.data;
  const { albumId, uploadId, before } = parsed.data;
  const id = 'p_' + (uploadId ?? crypto.randomUUID());
  if (uploadId) {
    const existing = (await loadPhotos(db, new Set([id])))[id];
    if (existing) return existing;
  }
  const variants = parts
    .filter((p) => p.name === 'image')
    .map(({ data }) => {
      const { width, height } = dimensions(data);
      if (!width || !height || Math.max(width, height) > 3200) throw invalid();
      return {
        data,
        row: {
          photoId: id,
          width,
          height,
          sizeBytes: data.length,
          storageKey: 'photos/' + id + '/' + Math.max(width, height) + '.webp'
        }
      };
    })
    .sort((a, b) => a.row.width - b.row.width);
  const largest = variants.at(-1)?.row;
  if (!largest || variants.length > 5) throw invalid();
  const size = Math.max(largest.width, largest.height);
  const sizes = [...new Set([400, 800, 1280, 2048, 3200].map((n) => Math.min(n, size)))];
  if (
    sizes.length !== variants.length ||
    variants.some(
      ({ row }, i) =>
        Math.max(row.width, row.height) !== sizes[i] ||
        Math.abs(row.width * largest.height - row.height * largest.width) > size
    )
  )
    throw invalid('Не совпадают размеры подготовленных вариантов.');
  const uploaded: string[] = [];
  try {
    for (const { data, row } of variants) {
      if (!(await storage.put(row.storageKey, data, 'image/webp')))
        throw createError({ statusCode: 409, message: 'Повтор ключа R2' });
      uploaded.push(row.storageKey);
    }
    await db.batch([
      db.insert(photos).values({
        id,
        alt,
        thumbhash,
        width: largest.width,
        height: largest.height,
        lat: location?.[0],
        lng: location?.[1],
        locationVisible: !!location && visible,
        takenAt: takenAt ? new Date(takenAt) : null
      }),
      db.insert(photoVariants).values(variants.map((v) => v.row)),
      ...(albumId ? attachUpload(db, albumId, id, before) : [])
    ]);
  } catch (err) {
    // Ответ D1 мог потеряться после успешной записи. Не удаляем файлы в таком случае.
    const committed = (await loadPhotos(db, new Set([id])))[id];
    if (committed) return committed;
    await Promise.allSettled(uploaded.map((key) => storage.delete(key)));
    if (String((err as Error).cause).includes('FOREIGN KEY')) throw invalid('Альбом недоступен.');
    throw err;
  }
  const photo = (await loadPhotos(db, new Set([id])))[id];
  if (!photo) throw invalid();
  return photo;
}
