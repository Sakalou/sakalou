import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { isCategory } from '../shared/utils/category.ts';
import { postStatement, readPost, STATEMENT_LIMIT } from './content/post.ts';

const usage = 'npm run content:publish -- <blog|rides>/<slug> [--update] [--remote] [--dry-run]';

function execute(statement: string, remote: boolean): boolean {
  const args = [
    'd1',
    'execute',
    'DB',
    remote ? '--remote' : '--local',
    '--json',
    '--command',
    statement
  ];
  const result = spawnSync('wrangler', args, { encoding: 'utf8' });
  if (result.error) throw result.error;
  if (result.status !== 0)
    throw new Error(result.stderr.trim() || result.stdout.trim() || 'Ошибка Wrangler');

  const response: unknown = JSON.parse(result.stdout);
  const query: unknown = Array.isArray(response) && response.length === 1 ? response[0] : null;
  if (
    !query ||
    typeof query !== 'object' ||
    !('success' in query) ||
    query.success !== true ||
    !('results' in query) ||
    !Array.isArray(query.results) ||
    query.results.length > 1
  ) {
    throw new Error('Неожиданный ответ Wrangler. Проверьте запись в D1.');
  }

  return query.results.length === 1;
}

function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      remote: { type: 'boolean', default: false },
      update: { type: 'boolean', default: false },
      'dry-run': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' }
    }
  });
  if (values.help) {
    console.log(usage);
    console.log('По умолчанию создаёт локальную запись. --remote публикует на сайте.');
    console.log('--update заменяет опубликованную запись. --dry-run проверяет файл без записи.');
    return;
  }

  const [category, slug, ...rest] = (positionals[0] ?? '').replace(/\.svx$/, '').split('/');
  if (
    positionals.length !== 1 ||
    !isCategory(category) ||
    !slug ||
    rest.length ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
  ) {
    throw new Error(usage);
  }

  const post = readPost(category, slug);
  const { meta, doc, warnings } = post;
  const date = new Date(meta.date);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== meta.date) {
    throw new Error(`Несуществующая дата: ${meta.date}`);
  }
  if (
    ![meta.title, meta.description, meta.image].every((field) => field.trim()) ||
    !doc.content.length
  ) {
    throw new Error('Заполните title, description, image и текст публикации.');
  }

  const statement = postStatement(post, values.update ? 'update' : 'create');
  const size = Buffer.byteLength(statement);
  if (size > STATEMENT_LIMIT)
    throw new Error(`Размер SQL ${size} Б превышает лимит ${STATEMENT_LIMIT} Б.`);

  const path = `/${category}/${slug}`;
  console.log(
    `${values.remote ? 'Cloudflare D1' : 'Локальная D1'} · ${values.update ? 'обновление' : 'создание'} · ${path}`
  );
  console.log(`${meta.title} · ${meta.date} · обложка ${meta.image}`);
  for (const warning of warnings) console.warn(warning);
  if (values['dry-run']) {
    console.log('Файл проверен без обращения к D1.');
    return;
  }

  if (!execute(statement, values.remote)) {
    throw new Error(
      values.update
        ? 'Опубликованная запись не найдена. Черновики не обновляются.'
        : 'Запись уже существует. Для обновления опубликованной статьи добавьте --update.'
    );
  }
  console.log(
    values.remote ? `Опубликовано: ${path}` : `Локальная проверка: http://localhost:3000${path}`
  );
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
