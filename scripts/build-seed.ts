/**
 * Конвертирует legacy/src/content/{rides,blog}/*.svx в SQL для D1: `.data/seed.sql`.
 * Запуск: `npm run content:build`. Загрузка в локальную D1: `npm run content:seed`.
 */
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

import type { DocNode } from '../shared/content/doc.ts';
import { CATEGORIES } from '../shared/utils/category.ts';
import { CONTENT_DIR, postStatement, readPost, STATEMENT_LIMIT } from './content/post.ts';

const OUT_FILE = '.data/seed.sql';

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

for (const category of CATEGORIES) {
  const dir = join(CONTENT_DIR, category);

  for (const file of readdirSync(dir)
    .filter((name) => name.endsWith('.svx'))
    .sort()) {
    const slug = basename(file, '.svx');
    const name = `${category}/${slug}`;
    const post = readPost(category, slug);
    warnings.push(...post.warnings);
    countNodes(post.doc.content);

    const statement = postStatement(post, 'seed');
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
