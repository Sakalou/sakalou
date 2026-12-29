import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import exifr from 'exifr';
import { rgbaToThumbHash } from 'thumbhash';

import { convertSvx } from '../content/svx.ts';
import type { DocNode, LegacyPhotoNode } from '../../shared/content/doc.ts';

const target = process.argv[2];

if (!target) throw Error('Укажите категорию и slug или --all');

const root = '.data/imagekit';
const quality = 82;
const hash = (data: Buffer) => createHash('sha256').update(data).digest('hex');

function sizes(width: number, height: number) {
  return [...new Set([400, 800, 1280, 2048].map((n) => Math.min(n, Math.max(width, height))))];
}

function save(path: string, data: Buffer | string) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path + '.tmp', data, { mode: 0o600 });
  renameSync(path + '.tmp', path);
}

// Static opaque WebP only. Copy the compressed image chunk into a simple RIFF container.
function stripMetadata(source: Buffer) {
  let image: Buffer | undefined;
  for (let i = 12; i < source.length;) {
    const tag = source.toString('ascii', i, i + 4);
    const size = source.readUInt32LE(i + 4);
    const end = i + 8 + size + (size % 2);
    if (end > source.length) throw Error('Повреждён WebP');
    if (tag === 'VP8 ' || tag === 'VP8L') {
      if (image) throw Error('Несколько кадров WebP');
      image = source.subarray(i, end);
    } else if (!['VP8X', 'EXIF', 'XMP '].includes(tag))
      throw Error('Нужна проверка блока WebP ' + tag);
    i = end;
  }
  if (!image) throw Error('Нет кадра WebP');
  const file = Buffer.concat([source.subarray(0, 12), image]);
  file.writeUInt32LE(file.length - 8, 4);
  return file;
}

async function metadata(exif?: Buffer) {
  const tags: {
    DateTimeOriginal?: string;
    OffsetTimeOriginal?: string;
    latitude?: number;
    longitude?: number;
  } = exif
    ? ((await exifr.parse(exif.subarray(exif.toString('ascii', 0, 4) === 'Exif' ? 6 : 0), {
        reviveValues: false
      })) ?? {})
    : {};
  const { DateTimeOriginal: local, OffsetTimeOriginal: offset, latitude, longitude } = tags;
  const date = local?.replace(/^(\d{4}):(\d\d):(\d\d) /, '$1-$2-$3T');
  const time = date && offset && /^[+-]\d\d:\d\d$/.test(offset) ? Date.parse(date + offset) : NaN;
  const gps =
    latitude !== undefined &&
    longitude !== undefined &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180
      ? [latitude, longitude]
      : null;
  return {
    takenAt: Number.isFinite(time) ? new Date(time).toISOString() : null,
    local,
    offset,
    gps
  };
}

interface Source {
  path: string;
  photoId: string;
  sha256: string;
  cover: boolean;
  occurrences: number;
  width: number;
  height: number;
}

const manifest: Source[] = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));
const active = manifest.filter((e) => e.cover || e.occurrences);

if (!active.length || new Set(active.map((e) => e.photoId)).size !== active.length)
  throw Error('Проверьте журнал ImageKit');
sharp.concurrency(1);

async function processPost(post: string) {
  if (!/^[a-z0-9-]+\/[a-z0-9-]+$/.test(post)) throw Error('Некорректный путь публикации');
  const output = join(root, 'processed', post);
  const entries = manifest.filter(
    (e) => e.path.startsWith(post + '/') && (e.cover || e.occurrences)
  );
  const { doc, meta } = convertSvx(
    readFileSync('legacy/src/content/' + post + '.svx', 'utf8'),
    post
  );
  const references = new Map<string, LegacyPhotoNode['attrs'][]>();

  function collect(nodes: DocNode[]) {
    for (const node of nodes) {
      if (node.type === 'photo' && 'file' in node.attrs) {
        const path = post + '/' + node.attrs.file;
        references.set(path, [...(references.get(path) ?? []), node.attrs]);
      } else if ('content' in node && node.content) collect(node.content);
    }
  }

  collect(doc.content);
  const paths = new Set([...references.keys(), post + '/' + meta.image]);
  if (entries.length !== paths.size || new Set(entries.map((e) => e.photoId)).size !== paths.size)
    throw Error('Проверьте список файлов и ID');

  async function prepare(e: Source) {
    const refs = references.get(e.path) ?? [];
    if (
      !paths.delete(e.path) ||
      e.cover !== (e.path === post + '/' + meta.image) ||
      refs.length !== e.occurrences ||
      !/^p_[\w-]+$/.test(e.photoId) ||
      e.path.split('/').length !== 3
    )
      throw Error('Список D1 отличается от .svx');
    const source = readFileSync(join(root, 'originals', e.path));
    if (hash(source) !== e.sha256) throw Error('Изменилась контрольная сумма');
    const input = sharp(source);
    const m = await input.metadata();
    const longest = Math.max(m.width, m.height);
    if (
      m.format !== 'webp' ||
      longest > 2048 ||
      m.hasProfile ||
      m.hasAlpha ||
      (m.orientation ?? 1) !== 1
    )
      throw Error('Требуется ручная проверка формата, профиля или ориентации');
    const { gps, ...time } = await metadata(m.exif);
    const { data, info } = await input
      .clone()
      .resize(100, 100, { fit: 'inside', withoutEnlargement: true })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const thumbhash = Buffer.from(rgbaToThumbHash(info.width, info.height, data)).toString(
      'base64'
    );
    const variants = [];
    for (const size of sizes(m.width, m.height)) {
      const buffer =
        size === longest
          ? stripMetadata(source)
          : await input.clone().resize(size, size, { fit: 'inside' }).webp({ quality }).toBuffer();
      const key = 'photos/' + e.photoId + '/' + size + '.webp';
      const path = join(output, key);
      save(path, buffer);
      const saved = readFileSync(path);
      const result = sharp(saved);
      const v = await result.metadata();
      if (
        !saved.equals(buffer) ||
        v.exif ||
        v.xmp ||
        v.iptc ||
        v.icc ||
        Math.max(v.width, v.height) !== size
      )
        throw Error('Ошибка проверки ' + key);
      const pixels = await result.raw().toBuffer();
      if (size === longest && !pixels.equals(await input.clone().raw().toBuffer()))
        throw Error('Изменились пиксели');
      variants.push({
        key,
        width: v.width,
        height: v.height,
        bytes: saved.length,
        sha256: hash(saved)
      });
    }
    const location = refs.find((r) => r.latlng)?.latlng ?? null;
    return {
      ...e,
      width: m.width,
      height: m.height,
      orientation: m.orientation ?? 1,
      thumbhash,
      ...time,
      refs,
      location,
      exifGps: gps,
      reviewGps: !!gps && !location,
      variants
    };
  }

  type Photo = Awaited<ReturnType<typeof prepare>>;
  const file = join(output, 'manifest.json');
  const previous: { quality: number; photos: Photo[] } | undefined = existsSync(file)
    ? JSON.parse(readFileSync(file, 'utf8'))
    : undefined;
  if (
    previous?.quality === quality &&
    previous.photos.length === entries.length &&
    entries.every((e, i) => {
      const old = previous.photos[i];
      return (
        old &&
        old.path === e.path &&
        old.photoId === e.photoId &&
        old.sha256 === e.sha256 &&
        old.cover === e.cover &&
        old.occurrences === e.occurrences &&
        e.cover === (e.path === post + '/' + meta.image) &&
        JSON.stringify(old.refs) === JSON.stringify(references.get(e.path) ?? []) &&
        old.width === e.width &&
        old.height === e.height &&
        old.variants.length === sizes(old.width, old.height).length &&
        old.variants.every(
          (v, index) =>
            v.key === 'photos/' + e.photoId + '/' + sizes(old.width, old.height)[index] + '.webp' &&
            existsSync(join(output, v.key)) &&
            hash(readFileSync(join(output, v.key))) === v.sha256
        ) &&
        hash(readFileSync(join(root, 'originals', e.path))) === e.sha256
      );
    })
  ) {
    console.log('Verified', post, entries.length);
    return previous.photos;
  }
  const photos: Photo[] = [];
  for (let i = 0; i < entries.length; i += 6) {
    photos.push(
      ...(await Promise.all(
        entries.slice(i, i + 6).map(async (e) => {
          try {
            return await prepare(e);
          } catch (err) {
            throw Error(e.path, { cause: err });
          }
        })
      ))
    );
  }
  save(file, JSON.stringify({ post, quality, photos }, null, 2) + '\n');
  console.log(post, photos.length, photos.flatMap((p) => p.variants).length);
  return photos;
}

const posts = target === '--all' ? [...new Set(active.map((e) => dirname(e.path)))] : [target];
const failures: string[] = [];
const completed: Awaited<ReturnType<typeof processPost>> = [];

for (const post of posts) {
  try {
    completed.push(...(await processPost(post)));
  } catch (err) {
    console.error(post, err);
    failures.push(post);
  }
}
if (failures.length) throw Error('Проверьте публикации: ' + failures.join(', '));

if (target === '--all') {
  const variants = completed.flatMap((p) => p.variants);
  const summary = {
    posts: posts.length,
    photos: completed.length,
    quality,
    variants: variants.length,
    bytes: variants.reduce((total, v) => total + v.bytes, 0)
  };
  const review = {
    missingAlt: completed.filter((p) => !p.refs.some((r) => r.alt.trim())),
    gpsOnlyInExif: completed.filter((p) => p.reviewGps),
    differentGps: completed.filter(
      (p) =>
        p.location &&
        p.exifGps &&
        p.location.some((value, i) => Math.abs(value - Number(p.exifGps?.[i])) > 0.00001)
    ),
    missingUtc: completed.filter((p) => !p.takenAt)
  };
  const report = {
    summary,
    review: Object.fromEntries(
      Object.entries(review).map(([name, photos]) => [name, photos.map((p) => p.path)])
    )
  };
  save(join(root, 'processed', 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(summary);
}
