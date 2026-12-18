# Сакалоў

Личный сайт-блог о велопоездках: <https://sakalou.by>.

Сайт переезжает со SvelteKit (SSG, GitHub Pages) на **Nuxt 4 с SSR на Cloudflare Workers**. Работа ведётся в ветке `nuxt`; пока она не влита, на `main` остаётся старая версия.

## Стек

- [Nuxt 4](https://nuxt.com) (`app/` и `server/`), Vue 3, TypeScript
- Nitro с пресетом `cloudflare_module` (Cloudflare Workers)
- Tailwind CSS 4 и `@tailwindcss/typography`
- Cloudflare D1 и Drizzle ORM (пока локально)
- Планируется: R2 для фото и GPX, Tiptap для текстов, MapLibre GL для карты, Cloudflare Access для админки

## Требования

- Node.js 24.15+ в ветке 24 (версия для разработки в `.node-version`, включён `engine-strict`)
- npm

## Разработка

```sh
npm install
npm run db:migrate    # создать таблицы в локальной D1
npm run content:seed  # загрузить посты из legacy/
npm run dev        # dev-сервер на http://localhost:3000
```

| Команда                 | Что делает                                                                 |
| ----------------------- | -------------------------------------------------------------------------- |
| `npm run dev`           | dev-сервер (Node, с эмуляцией привязок Cloudflare)                         |
| `npm run build`         | сборка в `.output/` под Cloudflare Workers                                 |
| `npm run preview`       | запуск собранной версии                                                    |
| `npm run check`         | проверка типов (`nuxt typecheck`)                                          |
| `npm run lint`          | проверка форматирования (Prettier) и ESLint                                |
| `npm run format`        | автоформатирование                                                         |
| `npm run db:generate`   | сгенерировать SQL-миграцию из `server/db/schema.ts` (drizzle-kit)          |
| `npm run db:migrate`    | применить миграции к локальной D1 (`wrangler d1 migrations apply --local`) |
| `npm run content:build` | конвертировать `legacy/src/content/**/*.svx` в `.data/seed.sql`            |
| `npm run content:seed`  | `content:build` и загрузка в локальную D1                                  |

## Структура

```
app/                 Vue-приложение: страницы, компоненты, композаблы, стили
  assets/css/        main.css (Tailwind)
  layouts/           default.vue (каркас сайта)
  components/        AppHeader, AppFooter, PageTitle, TextLink; general/ — тема, крошки;
                     post/ — Card, Grid, PreviewsSection, Article; doc/ — Renderer (JSON → Vue), Photo, Youtube
  composables/       useBreadcrumbs (крошки и schema.org), usePageSeo (метатеги и canonical)
  pages/             роуты: /, /[category], /[category]/[slug] (rides | blog)
  utils/             утилиты (категории, formatDate)
public/              статика: favicon.svg, sprite.svg
server/db/          схема Drizzle и запросы к D1
server/api/         API: /api/posts, /api/posts/[category]/[slug]
shared/content/     тип тела поста (ProseMirror JSON)
scripts/            конвертер .svx → JSON и генерация seed
migrations/         SQL-миграции D1
legacy/              прежний SvelteKit-сайт и .svx-посты (источник для миграции контента)
nuxt.config.ts       конфиг Nuxt и Nitro
wrangler.jsonc       конфиг Cloudflare Workers
```

Классы Tailwind из `nuxt.config.ts` подхватываются через `@source` в `app/assets/css/main.css`: Tailwind сканирует только папку `app/`.

## Деплой

После push в `nuxt` Cloudflare Workers Builds запускает `npm run build` и публикует Worker `sakalou` командой `npx wrangler --cwd .output deploy`. Проверить [временный сайт](https://sakalou.jekasokoloff.workers.dev) можно до переключения основного домена. Сборки остальных веток в Workers Builds отключены.

Версия Node.js для сборки задаётся переменной `NODE_VERSION` в Cloudflare. При обновлении сверяйте её с `.node-version`. Секреты хранятся в Cloudflare. Миграции D1 применяются отдельно от деплоя.

Для ручной публикации из корня проекта выполните обе команды.

```sh
npm run build
npx wrangler --cwd .output deploy
```

Пока `main` деплоится на GitHub Pages workflow `.github/workflows/deploy.yml`.

## План миграции

1. ✅ Каркас Nuxt + Cloudflare, шапка, футер, тема, крошки, страницы-заглушки
2. ✅ D1 + Drizzle, таблица `posts`
3. ✅ Конвертер `legacy/src/content/**/*.svx` → JSON (Tiptap/ProseMirror)
4. ✅ Публичные страницы на данных из D1 с теми же URL, og-теги
5. Деплой на Cloudflare с ImageKit, публикация отдельных `.svx` и переключение домена `sakalou.by`
6. [Медиатека, перенос фотографий из ImageKit в R2 и загрузка альбомов](docs/photos.md)
7. Редактор Tiptap в админке под Cloudflare Access
8. GPX и карта
9. Теги, поиск, блоки рекомендаций
