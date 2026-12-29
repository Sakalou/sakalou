import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Category } from '../../shared/utils/category.ts';
import { convertSvx, type ConvertedPost } from './svx.ts';

export const CONTENT_DIR = 'legacy/src/content';
export const STATEMENT_LIMIT = 100_000;

export function readPost(category: Category, slug: string) {
  const name = `${category}/${slug}`;
  const source = readFileSync(join(CONTENT_DIR, category, `${slug}.svx`), 'utf8');
  const post = convertSvx(source, name);
  const photos = post.doc.content.filter((node) => node.type === 'photo');

  if (!photos.some((node) => 'file' in node.attrs && node.attrs.file === post.meta.image)) {
    post.warnings.push(`${name}: обложки ${post.meta.image} нет среди фото в тексте`);
  }

  return { ...post, category, slug };
}

const sql = (value: string | null) =>
  value === null ? 'NULL' : `'${value.replaceAll("'", "''")}'`;

export function postStatement(
  { category, slug, meta, doc }: ConvertedPost & { category: Category; slug: string },
  mode: 'seed' | 'create' | 'update'
) {
  const fields = {
    title: sql(meta.title),
    description: sql(meta.description),
    date: sql(meta.date),
    cover: sql(meta.image),
    track_url: sql(meta.track ?? null),
    status: sql('published'),
    body: sql(JSON.stringify(doc))
  };

  // Условие в самом UPDATE защищает черновики без отдельного запроса на чтение.
  if (mode === 'update') {
    const changes = Object.entries(fields).map(([key, value]) => `${key} = ${value}`);
    return `UPDATE posts SET ${changes.join(', ')}, updated_at = unixepoch() WHERE category = ${sql(category)} AND slug = ${sql(slug)} AND status = 'published' AND cover_photo_id IS NULL RETURNING id;`;
  }

  const columns = { category: sql(category), slug: sql(slug), ...fields };
  const insert = `INSERT INTO posts (${Object.keys(columns).join(', ')}) VALUES (${Object.values(columns).join(', ')}) ON CONFLICT(category, slug) DO `;
  if (mode === 'create') return insert + 'NOTHING RETURNING id;';

  const updates = Object.keys(fields).map((key) => `${key} = excluded.${key}`);
  return (
    insert +
    `UPDATE SET ${updates.join(', ')}, updated_at = unixepoch() WHERE posts.cover_photo_id IS NULL;`
  );
}
