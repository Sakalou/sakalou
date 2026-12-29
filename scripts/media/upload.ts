import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { getPlatformProxy } from 'wrangler';
import type { R2Bucket } from '@cloudflare/workers-types';
import sharp from 'sharp';

import { createStorage } from '../../server/storage/index.ts';

const { values, positionals } = parseArgs({
  options: {
    local: { type: 'boolean' },
    all: { type: 'boolean' },
    remote: { type: 'boolean' },
    verify: { type: 'boolean' }
  },
  allowPositionals: true
});

const root = '.data/imagekit/processed';

if (
  positionals.length !== (values.all ? 0 : 1) ||
  [values.local, values.remote, values.verify].filter(Boolean).length > 1
)
  throw Error('Укажите категорию и slug или --all, выберите один режим');

type Source = {
  photoId: string;
  path: string;
  sha256: string;
  cover: boolean;
  occurrences: number;
};

const sources: Source[] = JSON.parse(readFileSync('.data/imagekit/manifest.json', 'utf8'));
const active = sources.filter((e) => e.cover || e.occurrences);

const posts = values.all
  ? [...new Set(active.map((e) => e.path.split('/').slice(0, 2).join('/')))]
  : positionals;

if (!posts.length) throw Error('Пустой журнал');

const expected = new Map<string, number>();

interface Variant {
  key: string;
  sha256: string;
  bytes: number;
  width: number;
  height: number;
}

interface Photo {
  sha256: string;
  photoId: string;
  path: string;
  width: number;
  height: number;
  variants: Variant[];
}

async function prepare(post: string) {
  if (!/^[a-z0-9-]+\/[a-z0-9-]+$/.test(post)) throw Error('Неверный путь ' + post);
  const dir = join(root, post);
  const refs = new Map(active.filter((e) => e.path.startsWith(post + '/')).map((e) => [e.path, e]));
  const manifest: { post: string; quality: number; photos: Photo[] } = JSON.parse(
    readFileSync(join(dir, 'manifest.json'), 'utf8')
  );
  if (manifest.post !== post || manifest.quality !== 82 || !manifest.photos.length)
    throw Error('Проверьте журнал обработки');
  const files = new Map<string, Variant>();

  function checked(v: Variant) {
    const data = readFileSync(join(dir, v.key));
    if (data.length !== v.bytes || createHash('sha256').update(data).digest('hex') !== v.sha256)
      throw Error('Повреждён файл ' + v.key);
    return data;
  }

  for (const p of manifest.photos) {
    const sizes = new Set(
      [400, 800, 1280, 2048].map((n) => Math.min(n, Math.max(p.width, p.height)))
    );
    if (
      refs.get(p.path)?.photoId !== p.photoId ||
      refs.get(p.path)?.sha256 !== p.sha256 ||
      !refs.delete(p.path) ||
      !/^p_[\w-]+$/.test(p.photoId) ||
      sizes.size !== p.variants.length
    )
      throw Error('Проверьте ' + p.path);
    for (const v of p.variants) {
      const size = Math.max(v.width, v.height);
      if (
        !sizes.delete(size) ||
        v.key !== 'photos/' + p.photoId + '/' + size + '.webp' ||
        expected.has(v.key)
      )
        throw Error('Некорректный ключ ' + v.key);
      const data = checked(v);
      const m = await sharp(data).metadata();
      const length = data.readUInt32LE(16);
      if (
        m.format !== 'webp' ||
        m.width !== v.width ||
        m.height !== v.height ||
        !['VP8 ', 'VP8L'].includes(data.toString('ascii', 12, 16)) ||
        length + 20 + (length % 2) !== data.length
      )
        throw Error('Ожидался WebP без метаданных ' + v.key);
      files.set(v.key, v);
      expected.set(v.key, v.bytes);
    }
  }
  if (refs.size) throw Error('Неполный журнал ' + post);

  async function verify(v: Variant) {
    const res = await fetch('https://media.sakalou.by/' + v.key, {
      redirect: 'error',
      signal: AbortSignal.timeout(20000)
    });
    const body = Buffer.from(await res.arrayBuffer());
    const cache = res.headers.get('cache-control') ?? '';
    if (
      res.status !== 200 ||
      res.headers.get('content-type') !== 'image/webp' ||
      !body.equals(checked(v))
    )
      throw Error(v.key + ' HTTP ' + res.status + ' ' + res.headers.get('content-type'));
    if (!['public', 'max-age=31536000', 'immutable'].every((d) => cache.split(/,\s*/).includes(d)))
      throw Error(v.key + ' Cache-Control ' + cache);
    return {
      key: v.key,
      sha256: v.sha256,
      bytes: v.bytes,
      cache,
      status: res.headers.get('cf-cache-status')
    };
  }

  return { post, dir, files, checked, verify };
}

const jobs = [];

for (const post of posts) jobs.push(await prepare(post));

const bytes = [...expected.values()].reduce((a, b) => a + b, 0);

console.log({ posts: jobs.length, files: expected.size, bytes });
if (values.all) {
  const { summary } = JSON.parse(readFileSync(join(root, 'report.json'), 'utf8'));
  if (
    summary.variants !== expected.size ||
    summary.bytes !== bytes ||
    summary.posts !== posts.length
  )
    throw Error('Расхождение со сводкой обработки');
}
if (values.local || values.remote || values.verify) {
  const proxy =
    values.remote || values.local
      ? await getPlatformProxy<{ MEDIA: R2Bucket }>({
          configPath: values.local ? 'wrangler.jsonc' : 'scripts/media/wrangler.jsonc',
          persist: !!values.local,
          remoteBindings: !!values.remote,
          envFiles: []
        })
      : undefined;
  const storage = proxy ? createStorage(proxy.env.MEDIA) : undefined;

  async function inventory() {
    const found = new Set<string>();
    if (storage)
      for await (const item of storage.list('photos/')) {
        if (!expected.has(item.key)) continue;
        if (expected.get(item.key) !== item.size) throw Error('Другой размер в R2 ' + item.key);
        found.add(item.key);
      }
    return found;
  }

  try {
    const existing = await inventory();
    if (storage) console.log({ existing: existing.size, missing: expected.size - existing.size });
    let total = 0,
      createdCount = 0;
    for (const { post, dir, files, checked, verify } of jobs) {
      async function transfer(v: Variant) {
        let created = false;
        for (let attempt = 0; ; attempt++) {
          try {
            if (storage && !created && !existing.has(v.key))
              created = await storage.put(v.key, checked(v), 'image/webp');
            if (values.local && storage) {
              const file = await storage.get(v.key);
              if (!file) throw Error('Нет локального файла ' + v.key);
              const reader = file.body.getReader();
              const chunks: Uint8Array[] = [];
              while (true) {
                const part = await reader.read();
                if (part.done) break;
                chunks.push(part.value);
              }
              if (!Buffer.concat(chunks).equals(checked(v)))
                throw Error('Ошибка локального R2 ' + v.key);
              return { key: v.key, created };
            }
            return { ...(await verify(v)), created };
          } catch (error) {
            if (attempt >= 3) throw error;
            await delay(1000 * 2 ** attempt);
          }
        }
      }

      const queue = files.values();
      const results: Awaited<ReturnType<typeof transfer>>[] = [];

      async function worker() {
        for (const v of queue) results.push(await transfer(v));
      }

      const batch = await Promise.allSettled(Array.from({ length: values.all ? 12 : 4 }, worker));
      for (const item of batch) if (item.status === 'rejected') throw item.reason;
      if (results.length !== files.size) throw Error('Неполная проверка ' + post);
      const file = join(
        dir,
        values.local
          ? 'local.json'
          : values.remote && results.some((r) => r.created)
            ? 'upload.json'
            : 'verify.json'
      );
      writeFileSync(
        file + '.tmp',
        JSON.stringify({ post, checkedAt: new Date(), results }, null, 2) + '\n'
      );
      renameSync(file + '.tmp', file);
      total += results.length;
      createdCount += results.filter((r) => r.created).length;
      console.log(post, total, createdCount);
    }
    if (storage && (await inventory()).size !== expected.size)
      throw Error('Не все ключи найдены в R2');
    console.log({ verified: total, created: createdCount, bytes });
  } finally {
    await proxy?.dispose();
  }
}
