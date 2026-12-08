/**
 * Конвертирует legacy/src/content/{rides,blog}/*.svx в SQL для D1: `.data/seed.sql`.
 * Запуск: `npm run content:build`. Загрузка в локальную D1: `npm run content:seed`.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { DocNode } from '../shared/content/doc.ts';
import { convertSvx } from './content/svx.ts';

const CONTENT_DIR = 'legacy/src/content';
const OUT_FILE = '.data/seed.sql';
/** Лимит D1 на длину одного SQL-запроса — 100 КБ. */
const STATEMENT_LIMIT = 100_000;

const sql = (value: string | null) =>
  value === null ? 'NULL' : `'${value.replaceAll("'", "''")}'`;

const counts = new Map<string, number>();
const statements: string[] = [];
const warnings: string[] = [];
let largest = { name: '', size: 0 };

function countNodes(nodes: DocNode[] = []) {
  for (const node of nodes) {
    counts.set(node.type, (counts.get(node.type) ?? 0) + 1);

    if ('content' in node) countNodes(node.content);
  }
}

for (const category of ['rides', 'blog']) {
  const dir = join(CONTENT_DIR, category);

  for (const file of readdirSync(dir)
    .filter((name) => name.endsWith('.svx'))
    .sort()) {
    const slug = basename(file, '.svx');
    const name = `${category}/${slug}`;
    const {
      meta,
      doc,
      warnings: postWarnings
    } = convertSvx(readFileSync(join(dir, file), 'utf8'), name);

    warnings.push(...postWarnings);
    countNodes(doc.content);

    const photos = doc.content.filter((node) => node.type === 'photo');

    if (!photos.some((node) => node.attrs.file === meta.image)) {
      warnings.push(`${name}: обложки ${meta.image} нет среди фото в тексте`);
    }

    const columns = {
      category: sql(category),
      slug: sql(slug),
      title: sql(meta.title),
      description: sql(meta.description),
      date: sql(meta.date),
      cover: sql(meta.image),
      track_url: sql(meta.track ?? null),
      status: sql('published'),
      body: sql(JSON.stringify(doc))
    };
    const updates = Object.keys(columns)
      .filter((column) => column !== 'category' && column !== 'slug')
      .map((column) => `${column} = excluded.${column}`)
      .concat('updated_at = unixepoch()');
    const statement =
      `INSERT INTO posts (${Object.keys(columns).join(', ')}) VALUES (${Object.values(columns).join(', ')}) ` +
      `ON CONFLICT(category, slug) DO UPDATE SET ${updates.join(', ')};`;
    const size = Buffer.byteLength(statement);

    if (size > largest.size) largest = { name, size };
    if (size > STATEMENT_LIMIT) warnings.push(`${name}: запрос ${size} Б, больше лимита D1`);

    statements.push(statement);
  }
}

mkdirSync('.data', { recursive: true });
writeFileSync(OUT_FILE, statements.join('\n') + '\n');

console.log(`Постов: ${statements.length} → ${OUT_FILE}`);
console.log('Узлы:', Object.fromEntries([...counts].sort()));
console.log(
  `Самый большой запрос: ${largest.name}, ${largest.size} Б (лимит D1 ${STATEMENT_LIMIT})`
);

if (warnings.length) console.warn(`Предупреждения (${warnings.length}):\n${warnings.join('\n')}`);
