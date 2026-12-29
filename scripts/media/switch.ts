import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import type { D1Database } from '@cloudflare/workers-types';
import { getPlatformProxy } from 'wrangler';

import type { Doc, DocNode } from '../../shared/content/doc.ts';
import { isCategory } from '../../shared/utils/category.ts';
import { readPost } from '../content/post.ts';

interface PostRow {
  id: number;
  category: string;
  slug: string;
  body: string;
  cover: string;
  cover_photo_id: string | null;
  updated_at: number;
}

interface Entry {
  path: string;
  photoId: string;
  sha256: string;
}

export function linkPhotos(doc: Doc, post: string, cover: string) {
  const manifest: Entry[] = JSON.parse(readFileSync('.data/imagekit/manifest.json', 'utf8'));
  const files = new Map(manifest.map((e) => [e.path, e]));
  const used = new Set<string>();

  function lookup(file: string) {
    const entry = files.get(post + '/' + file);
    assert(entry?.sha256, 'Нет обработанного снимка ' + file);
    return entry.photoId;
  }

  function convert(nodes: DocNode[]) {
    for (const node of nodes) {
      if (node.type === 'photo') {
        assert('file' in node.attrs, 'Неожиданный формат фотографии');
        const { file, caption } = node.attrs;
        const photoId = lookup(file);
        used.add(photoId);
        node.attrs = { photoId, caption };
      } else if ('content' in node && node.content) convert(node.content);
    }
  }

  convert(doc.content);
  return { body: JSON.stringify(doc), coverId: lookup(cover), ids: [...used] };
}

export async function saveMedia(
  db: D1Database,
  row: PostRow,
  update?: ReturnType<typeof readPost>
) {
  const path = row.category + '/' + row.slug;
  const cover = update?.meta.image ?? row.cover;
  const { body, coverId, ids } = linkPhotos(update?.doc ?? JSON.parse(row.body), path, cover);
  const selected = new Set([...ids, coverId]);
  const available = await db
    .prepare(
      `SELECT DISTINCT p.id FROM photos p JOIN photo_variants v ON p.id=v.photo_id
 WHERE p.deleted_at IS NULL AND p.id IN (SELECT value FROM json_each(?))`
    )
    .bind(JSON.stringify([...selected]))
    .all<{ id: string }>();
  assert.equal(available.results.length, selected.size, 'Сначала импортируйте все фото ' + path);
  const changed = update ? 'title=?,description=?,date=?,track_url=?,updated_at=unixepoch(),' : '';
  const fields = update
    ? [update.meta.title, update.meta.description, update.meta.date, update.meta.track ?? null]
    : [];
  // Смена документа и пересборка только опубликованных использований в одном batch.
  const [saved] = await db.batch([
    db
      .prepare(
        `UPDATE posts SET ${changed}body=?,cover=?,cover_photo_id=? WHERE id=? AND status='published' AND body=? AND cover=? AND cover_photo_id IS ? AND updated_at=?`
      )
      .bind(
        ...fields,
        body,
        cover,
        coverId,
        row.id,
        row.body,
        row.cover,
        row.cover_photo_id,
        row.updated_at
      ),
    db
      .prepare(
        "DELETE FROM post_photo_usages WHERE post_id=? AND version='published' AND EXISTS (SELECT 1 FROM posts WHERE id=? AND body=? AND cover_photo_id=?)"
      )
      .bind(row.id, row.id, body, coverId),
    db
      .prepare(
        `INSERT INTO post_photo_usages(photo_id,post_id,version) SELECT value,?,'published' FROM json_each(?) WHERE EXISTS (SELECT 1 FROM posts WHERE id=? AND body=? AND cover_photo_id=?)`
      )
      .bind(row.id, JSON.stringify(ids), row.id, body, coverId)
  ]);
  assert.equal(saved?.meta.changes, 1, 'Статья изменилась во время импорта ' + path);
  console.log(path, ids.length);
}

export async function withMediaDb(remote: boolean, task: (db: D1Database) => Promise<void>) {
  const proxy = await getPlatformProxy<{ DB: D1Database }>({
    configPath: remote ? 'scripts/media/d1.jsonc' : 'wrangler.jsonc',
    remoteBindings: remote,
    persist: !remote,
    envFiles: []
  });
  try {
    await task(proxy.env.DB);
  } finally {
    await proxy.dispose();
  }
}

export async function findPost(db: D1Database, path: string) {
  const row = await db
    .prepare(
      "SELECT id,category,slug,body,cover,cover_photo_id,updated_at FROM posts WHERE category||'/'||slug=? AND status='published'"
    )
    .bind(path)
    .first<PostRow>();
  assert(row, 'Не найдена опубликованная статья ' + path);
  return row;
}

if (import.meta.main) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { all: { type: 'boolean' }, remote: { type: 'boolean' } }
  });
  assert(positionals.length === (values.all ? 0 : 1), 'Укажите category/slug или --all');
  const paths = values.all
    ? [
        ...new Set(
          (JSON.parse(readFileSync('.data/imagekit/manifest.json', 'utf8')) as Entry[]).map((e) =>
            e.path.split('/').slice(0, 2).join('/')
          )
        )
      ]
    : positionals;
  await withMediaDb(!!values.remote, async (db) => {
    for (const path of paths) {
      const row = await findPost(db, path);
      if (row.cover_photo_id) continue;
      assert(isCategory(row.category));
      const { meta, doc } = readPost(row.category, row.slug);
      assert.equal(row.cover, meta.image);
      assert.deepEqual(
        JSON.parse(row.body),
        JSON.parse(JSON.stringify(doc)),
        path + ' отличается от .svx'
      );
      await saveMedia(db, row);
    }
  });
}
