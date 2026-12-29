import assert from 'node:assert/strict';
import { globSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import type { DocNode, LegacyPhotoNode } from '../../shared/content/doc.ts';
import { isCategory } from '../../shared/utils/category.ts';
import { readPost, STATEMENT_LIMIT } from '../content/post.ts';

// Разовый перенос исходного набора ImageKit. Никаких запросов к D1.
const descriptions = new Map(
  Object.entries({
    'center-of-europe/boat-leaves.webp': 'Опавшие осенние листья на деревянных досках',
    'dozhinki-2026/straw-tractor.webp': 'Трактор из соломенных тюков посреди поля',
    'polesye-spring/polesye-swamp-ford.webp':
      'Велосипедист переносит велосипед через заболоченный участок дороги',
    'sakartvelo-day-4/primitive-people-mosaic.webp': 'Мозаика с изображением охотников и оленей',
    'sakartvelo-day-5/bicycle-monument.webp': 'Туристический велосипед у каменного барельефа',
    'sakartvelo-day-8/cyclist-descending-mountain-road.webp':
      'Велосипедист спускается по горной дороге на фоне заснеженных вершин',
    'sakartvelo-day-9/bench-mountain-background.webp':
      'Велосипедист на скамейке перед заснеженными горами',
    'sakartvelo-day-10/svan-towers-road-view.webp':
      'Сванские башни на фоне зелёного горного склона',
    'sakartvelo-day-11/inguri-dam-side-view.webp': 'Арочная плотина Ингурской ГЭС среди гор',
    'sakartvelo-day-12/batumi-beautiful-houses-promenade.webp':
      'Жилые дома и современные высотки Батуми',
    'shrimp-trip/shrimp-monument.webp': 'Памятник креветке в городском парке',
    'vici-vici-vici/icy-forest-road.webp': 'Покрытая льдом дорога среди зимнего леса'
  })
);

const trips = new Map([
  ['sakartvelo', 'Вело-Сакартвело'],
  ['prague-berlin', 'Из Праги в Берлин на велосипеде'],
  ['tour-of-polesye', 'Турне по Полесью']
]);

const belarus = new Set([
  '11-years-together',
  'center-of-europe',
  'farewell-to-winter',
  'polesye-heat',
  'polesye-spring',
  'shrimp-trip',
  'to-abandoned-train',
  'to-augustow-canal',
  'tour-of-polesye-day-1',
  'tour-of-polesye-day-2',
  'tour-of-polesye-day-3',
  'wooden-people'
]);

interface Variant {
  key: string;
  sha256: string;
  bytes: number;
  width: number;
  height: number;
}

interface Photo {
  path: string;
  photoId: string;
  sha256: string;
  thumbhash: string;
  width: number;
  height: number;
  local?: string;
  takenAt: string | null;
  location: [number, number] | null;
  exifGps: [number, number] | null;
  refs: LegacyPhotoNode['attrs'][];
  variants: Variant[];
}

const times = { explicit: 0, minsk: 0, prague: 0, curonian: 0, missing: 0 };

function timestamp(p: Photo, slug: string) {
  let iso = p.takenAt;
  if (iso) times.explicit++;
  else if (!p.local) {
    times.missing++;
    return null;
  } else if (slug === 'curonian-spit') {
    times.curonian++;
    return null;
  } else {
    const prague = /^prague-berlin(-day-[1-4])?$/.test(slug);
    assert(prague || belarus.has(slug), 'Неизвестный часовой пояс ' + slug);
    times[prague ? 'prague' : 'minsk']++;
    iso = p.local.replace(/^(\d{4}):(\d\d):(\d\d) /, '$1-$2-$3T') + (prague ? '+02:00' : '+03:00');
  }
  const seconds = Math.floor(Date.parse(iso) / 1000);
  assert(Number.isSafeInteger(seconds), p.path);
  return seconds;
}

type Row = (string | number | null)[];

const photos: Row[] = [],
  variants: Row[] = [],
  albums: Row[] = [],
  links: Row[] = [];

type Member = { id: string; caption: string | null };

interface Album {
  id: string;
  title: string;
  parent: string | null;
  cover: string;
  members: Member[];
}

const children: Album[] = [];
const ids = new Set<string>();
const keys = new Set<string>();

let visible = 0,
  fromExif = 0;

const root = '.data/imagekit/processed';

for (const file of globSync(root + '/*/*/manifest.json').sort((a, b) =>
  a.localeCompare(b, 'en', { numeric: true })
)) {
  const data: { post: string; photos: Photo[] } = JSON.parse(readFileSync(file, 'utf8'));
  const [category, slug] = data.post.split('/');
  assert(category && isCategory(category) && slug && dirname(file) === join(root, category, slug));
  const { meta, doc } = readPost(category, slug);
  const log: { results: Variant[] } = JSON.parse(
    readFileSync(join(dirname(file), 'upload.json'), 'utf8')
  );
  const uploaded = new Map(log.results.map((v) => [v.key, v]));
  const byFile = new Map(data.photos.map((p) => [p.path, p]));
  const cover = byFile.get(data.post + '/' + meta.image);
  assert(cover);
  const members: Member[] = [];

  function visit(nodes: DocNode[]) {
    for (const n of nodes) {
      if (n.type === 'photo' && 'file' in n.attrs) {
        const p = byFile.get(data.post + '/' + n.attrs.file);
        assert(p);
        assert.deepEqual(p.refs, [n.attrs]);
        members.push({ id: p.photoId, caption: n.attrs.caption ?? null });
      } else if ('content' in n && n.content) visit(n.content);
    }
  }

  visit(doc.content);
  if (!cover.refs.length) members.unshift({ id: cover.photoId, caption: null });
  assert.equal(members.length, data.photos.length);
  assert.equal(new Set(members.map((m) => m.id)).size, members.length);
  for (const p of data.photos) {
    assert(!ids.has(p.photoId));
    ids.add(p.photoId);
    const fallback = p.path.slice('rides/'.length);
    const alt = p.refs[0]?.alt ?? descriptions.get(fallback);
    assert(alt && alt.trim(), p.path);
    if (!p.refs.length) assert(p === cover && descriptions.delete(fallback));
    const gps = p.location ?? p.exifGps;
    if (gps) visible++;
    if (!p.location && gps) {
      assert(p === cover && !p.refs.length);
      fromExif++;
    }
    photos.push([
      p.photoId,
      alt,
      p.width,
      p.height,
      p.thumbhash,
      timestamp(p, slug),
      gps?.[0] ?? null,
      gps?.[1] ?? null,
      Number(!!gps),
      p.sha256
    ]);
    for (const v of p.variants) {
      const entry = uploaded.get(v.key);
      assert(
        entry && entry.sha256 === v.sha256 && entry.bytes === v.bytes && !keys.has(v.key),
        v.key
      );
      keys.add(v.key);
      variants.push([p.photoId, v.key, v.width, v.height, v.bytes]);
    }
  }
  const trip = [...trips.keys()].find((t) => slug === t || slug.startsWith(t + '-day-'));
  children.push({
    id: 'a_' + category + '_' + slug,
    title: slug === 'prague-berlin' ? 'Пролог. Прага' : meta.title,
    parent: trip ? 'a_trip_' + trip : null,
    cover: cover.photoId,
    members
  });
}

function addAlbum(a: Album) {
  albums.push([a.id, a.title, a.parent, a.cover]);
  a.members.forEach((m, i) => links.push([a.id, m.id, (i + 1) * 100, m.caption]));
}

for (const [trip, title] of trips) {
  const id = 'a_trip_' + trip;
  const days = children.filter((a) => a.parent === id);
  const first = days[0];
  assert(first);
  const members = days.flatMap((d) => d.members);
  addAlbum({ id, title, parent: null, cover: first.cover, members });
  console.log(title, days.length, members.length);
}
children.forEach(addAlbum);
assert.deepEqual(times, { explicit: 960, minsk: 431, prague: 134, curonian: 41, missing: 10 });
assert.deepEqual(
  [descriptions.size, photos.length, variants.length, albums.length, visible, fromExif],
  [0, 1576, 6298, 43, 1482, 11]
);

function insert(table: string, columns: string, rows: Row[]) {
  const statements = [];
  for (let i = 0; i < rows.length; i += 100) {
    const tuples = rows
      .slice(i, i + 100)
      .map(
        (row) =>
          '(' +
          row
            .map((v) =>
              v === null
                ? 'NULL'
                : typeof v === 'string'
                  ? "'" + v.replaceAll("'", "''") + "'"
                  : String(v)
            )
            .join(',') +
          ')'
      );
    const sql = 'INSERT INTO ' + table + ' (' + columns + ') VALUES ' + tuples.join(',') + ';';
    assert(Buffer.byteLength(sql) < STATEMENT_LIMIT);
    statements.push(sql);
  }
  return statements.join('\n');
}

const sql = [
  insert(
    'photos',
    'id,alt,width,height,thumbhash,taken_at,lat,lng,location_visible,source_hash',
    photos
  ),
  insert('photo_variants', 'photo_id,storage_key,width,height,size_bytes', variants),
  insert('albums', 'id,title,parent_id,cover_photo_id', albums),
  insert('album_photos', 'album_id,photo_id,sort_order,caption', links)
].join('\n');

writeFileSync('.data/imagekit/media.sql', sql + '\n', { mode: 0o600 });
console.log({
  times,
  visible,
  fromExif,
  photos: photos.length,
  variants: variants.length,
  albums: albums.length,
  links: links.length
});
