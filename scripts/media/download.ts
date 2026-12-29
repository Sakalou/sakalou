import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import sharp from 'sharp';

import type { DocNode } from '../../shared/content/doc.ts';

const root = '.data/imagekit';
const manifest = join(root, 'manifest.json');

const { values } = parseArgs({
  options: {
    remote: { type: 'boolean' },
    'inventory-only': { type: 'boolean' },
    'verify-only': { type: 'boolean' }
  }
});

if (values['inventory-only'] && values['verify-only']) {
  throw Error('Выберите один режим проверки.');
}

const sha256 = (data: Buffer) => createHash('sha256').update(data).digest('hex');

interface Entry {
  path: string;
  photoId: string;
  cover: boolean;
  occurrences: number;
  sha256?: string;
  bytes?: number;
  width?: number;
  height?: number;
  orientation?: number;
  hasExif?: boolean;
  error?: string;
}

function save(file: string, data: unknown) {
  const temp = file + '.tmp';
  writeFileSync(temp, JSON.stringify(data, null, 2) + '\n', { mode: 0o600 });
  renameSync(temp, file);
}

function inventory() {
  const result = execFileSync(
    'wrangler',
    [
      'd1',
      'execute',
      'DB',
      values.remote ? '--remote' : '--local',
      '--json',
      '--command',
      'SELECT category,slug,cover,body FROM posts ORDER BY category,slug'
    ],
    { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }
  );
  const [{ success, results: posts }] = JSON.parse(result) as [
    {
      success: boolean;
      results: { category: string; slug: string; cover: string; body: string }[];
    }
  ];
  if (!success || !Array.isArray(posts) || !posts.length) throw Error('Пустой ответ D1');
  const previous: Entry[] = existsSync(manifest) ? JSON.parse(readFileSync(manifest, 'utf8')) : [];
  const entries = new Map(previous.map((e) => [e.path, { ...e, cover: false, occurrences: 0 }]));
  for (const { category, slug, cover, body } of posts) {
    function add(file: string, isCover: boolean) {
      const parts = [category, slug, file];
      if (
        !parts.every(
          (p) => typeof p === 'string' && /^[\p{L}\p{M}\d_.-]+$/u.test(p) && p !== '.' && p !== '..'
        ) ||
        !/\.webp$/i.test(file)
      )
        throw Error('Недопустимый путь: ' + parts.join('/'));
      const path = parts.join('/');
      const e = entries.get(path) ?? {
        path,
        photoId: 'p_' + randomBytes(12).toString('base64url'),
        cover: false,
        occurrences: 0
      };
      if (isCover) e.cover = true;
      else e.occurrences++;
      entries.set(path, e);
    }

    function visit(nodes: DocNode[]) {
      for (const node of nodes) {
        if (node.type === 'photo') {
          if ('file' in node.attrs) add(node.attrs.file, false);
          else {
            const { photoId } = node.attrs;
            const original = previous.find((e) => e.photoId === photoId);
            if (!original || !original.path.startsWith(category + '/' + slug + '/'))
              throw Error('Нет исходного пути ImageKit для ' + node.attrs.photoId);
            add(original.path.split('/').at(-1) ?? '', false);
          }
        }
        if ('content' in node && node.content) visit(node.content);
      }
    }

    add(cover, true);
    visit(JSON.parse(body).content);
  }
  const all = [...entries.values()];
  const paths = all.map((e) => e.path.normalize('NFC').toLowerCase());
  if (new Set(paths).size !== paths.length) throw Error('Конфликт имён файлов на диске');
  const active = all.filter((e) => e.cover || e.occurrences);
  console.log({
    posts: posts.length,
    paths: active.length,
    inline: active.reduce((n, e) => n + e.occurrences, 0),
    coverOnly: active.filter((e) => !e.occurrences).length
  });
  return { all, active };
}

async function download(path: string) {
  const url =
    'https://ik.imagekit.io/sakalou/' +
    path.split('/').map(encodeURIComponent).join('/') +
    '?tr=orig-true';
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (!response.ok) {
        await response.body?.cancel();
        throw Error('HTTP ' + response.status);
      }
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      if (attempt >= 3 || (error instanceof Error && error.message === 'HTTP 404')) throw error;
      await delay(1000 * 2 ** attempt);
    }
  }
}

async function inspect(entry: Entry) {
  const target = join(root, 'originals', entry.path);
  const local = existsSync(target);
  if (!local && values['verify-only']) throw Error('Нет локальной копии');
  if (values['verify-only'] && !entry.sha256) throw Error('В журнале нет контрольной суммы');
  const data = local ? readFileSync(target) : await download(entry.path);
  const hash = sha256(data);
  if (entry.sha256 && hash !== entry.sha256) throw Error('SHA-256 отличается от журнала');
  const image = sharp(data, { failOn: 'warning' });
  const meta = await image.metadata();
  if (meta.format !== 'webp' || data.readUInt32LE(4) + 8 !== data.length)
    throw Error('Некорректный WebP');
  await image.raw().toBuffer();
  if (!local) {
    mkdirSync(dirname(target), { recursive: true, mode: 0o700 });
    const temp = target + '.part';
    writeFileSync(temp, data, { mode: 0o600 });
    if (sha256(readFileSync(temp)) !== hash) throw Error('Ошибка проверки после записи');
    renameSync(temp, target);
  }
  Object.assign(entry, {
    sha256: hash,
    bytes: data.length,
    width: meta.width,
    height: meta.height,
    orientation: meta.orientation,
    hasExif: Boolean(meta.exif)
  });
  delete entry.error;
  return !local;
}

mkdirSync(root, { recursive: true, mode: 0o700 });

const { all, active } = inventory();

save(manifest, all);
if (!values['inventory-only']) {
  let done = 0,
    downloaded = 0;
  const queue = active.values();

  async function worker() {
    for (const entry of queue) {
      try {
        if (await inspect(entry)) downloaded++;
      } catch (e) {
        entry.error = e instanceof Error ? e.message : String(e);
        console.error(entry.path, entry.error);
      }
      done++;
      if (done % 25 === 0) save(manifest, all);
      if (done % 100 === 0) console.log(done, '/', active.length);
    }
  }

  await Promise.all(Array.from({ length: 5 }, worker));
  save(manifest, all);
  const ok = active.filter((e) => !e.error);
  const groups = new Map<string, string[]>();
  for (const e of ok) {
    if (e.sha256) {
      const paths = groups.get(e.sha256) ?? [];
      paths.push(e.path);
      groups.set(e.sha256, paths);
    }
  }
  const errors = active.filter((e) => e.error).map(({ path, error }) => ({ path, error }));
  const duplicates = [...groups.values()].filter((g) => g.length > 1);
  const summary = {
    files: ok.length,
    bytes: ok.reduce((n, e) => n + (e.bytes ?? 0), 0),
    withExif: ok.filter((e) => e.hasExif).length,
    errors: errors.length,
    duplicateGroups: duplicates.length
  };
  save(join(root, 'report.json'), {
    summary,
    errors,
    duplicates,
    nonStandardSizes: ok
      .filter((e) => Math.max(e.width ?? 0, e.height ?? 0) !== 2048)
      .map(({ path, width, height }) => ({ path, width, height })),
    checkOrientation: ok.filter((e) => (e.orientation ?? 1) !== 1).map((e) => e.path),
    withoutExif: ok.filter((e) => !e.hasExif).map((e) => e.path),
    coversWithoutInlineAlt: ok.filter((e) => !e.occurrences).map((e) => e.path),
    unreferencedLocal: all.filter((e) => !e.cover && !e.occurrences).map((e) => e.path)
  });
  console.log({ ...summary, downloaded });
  if (errors.length) process.exitCode = 1;
}
