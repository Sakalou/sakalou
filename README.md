# Сакалоў

Личный сайт-блог о велопоездках: <https://sakalou.by>.

На основном домене работает **Nuxt 4 с SSR на Cloudflare Workers** из ветки `nuxt`. В `legacy-sveltekit` остаётся старая версия на SvelteKit.

## Стек

- [Nuxt 4](https://nuxt.com) (`app/` и `server/`), Vue 3, TypeScript
- Nitro с пресетом `cloudflare_module` (Cloudflare Workers)
- Tailwind CSS 4 и `@tailwindcss/typography`
- Cloudflare D1 и Drizzle ORM (локально и в Cloudflare)
- Cloudflare R2 для медиатеки и ImageKit для старого формата документов.
- Tiptap для текстов и Cloudflare Access для админки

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

| Команда                                | Что делает                                                                 |
| -------------------------------------- | -------------------------------------------------------------------------- |
| `npm run dev`                          | dev-сервер (Node, с эмуляцией привязок Cloudflare)                         |
| `npm run build`                        | сборка в `.output/` под Cloudflare Workers                                 |
| `npm run preview`                      | запуск собранной версии                                                    |
| `npm run check`                        | проверка типов (`nuxt typecheck`)                                          |
| `npm run lint`                         | проверка форматирования (Prettier) и ESLint                                |
| `npm run format`                       | автоформатирование                                                         |
| `npm run db:generate`                  | сгенерировать SQL-миграцию из `server/db/schema.ts` (drizzle-kit)          |
| `npm run db:migrate`                   | применить миграции к локальной D1 (`wrangler d1 migrations apply --local`) |
| `npm run content:build`                | конвертировать `legacy/src/content/**/*.svx` в `.data/seed.sql`            |
| `npm run content:publish -- blog/slug` | создать один пост локально, `--remote` для Cloudflare                      |
| `npm run content:seed`                 | `content:build` и загрузка в локальную D1                                  |

## Локальная медиатека

При `npm run dev` модуль `nitro-cloudflare-dev` читает [wrangler.jsonc](wrangler.jsonc). Привязка `MEDIA` использует локальный R2 в `.wrangler/state/v3`. Команды ниже выполняйте из корня проекта с собственным тестовым WebP и свободным ключом. CLI пишет напрямую в бакет, минуя проверку перезаписи приложения.

```sh
npx wrangler r2 object put sakalou-media/photos/p_demo/400.webp --local --file ./demo.webp --content-type image/webp
curl -I http://localhost:3000/media/photos/p_demo/400.webp
npx wrangler r2 object delete sakalou-media/photos/p_demo/400.webp --local
```

[Маршрут разработки](server/routes/media/[...path].dev.ts) принимает GET и HEAD только для ключей вида `photos/<id>/400.webp` или `photos/<id>/v2/400.webp`. Он не входит в production-сборку. В ней `mediaUrl(key)` использует `https://media.sakalou.by`. Для настройки адресов доступны `NUXT_PUBLIC_MEDIA_URL` и `NUXT_PUBLIC_IMAGE_KIT_URL`. Выбор источника зависит от формата вставки и наличия cover_photo_id.

## Инвентаризация ImageKit

[Скрипт скачивания](scripts/media/download.ts) запускается из корня проекта. По умолчанию список берётся из локальной D1. Здесь `--remote` выбирает рабочую D1 только для чтения. Файлы сохраняются локально в обоих режимах.

```sh
npm run media:download -- --remote --inventory-only  # обновить список по D1
npm run media:download -- --remote                   # скачать недостающие WebP
npm run media:download -- --remote --verify-only     # проверить локальные копии по журналу
```

Журнал и файлы общие для обоих источников D1. Запускайте по одной команде за раз. Фотографии могут содержать GPS. Храните `.data/imagekit/` вне Git и публичных каталогов. [Порядок сверки и ограничения](docs/photos.md#локальная-инвентаризация).

## Обработка фотографий ImageKit

После скачивания запускайте [обработку](scripts/media/process.ts) из корня проекта.

```sh
npm run media:process -- rides/sakartvelo-day-10  # одна публикация
npm run media:process -- --all                   # все публикации из журнала
```

Скрипт работает локально. При повторном запуске пропускает проверенные публикации. После успешного полного прохода сводка и список фотографий для проверки доступны в `.data/imagekit/processed/report.json`. [Формат и ограничения](docs/photos.md#обработка-imagekit).

## Загрузка фотографий в R2

```sh
npm run media:upload -- rides/sakartvelo-day-10           # локальная проверка
npm run media:upload -- rides/sakartvelo-day-10 --remote  # запись в публичный бакет
npm run media:upload -- rides/sakartvelo-day-10 --verify  # чтение через media.sakalou.by

npm run media:upload -- --all           # локальная проверка всего набора
npm run media:upload -- --all --remote  # загрузка недостающих вариантов и проверка всех
npm run media:upload -- --all --verify  # проверка всего набора через публичный домен
```

Запускайте после успешной обработки актуальной версии статьи. Только режим `--remote` требует авторизации Wrangler и пишет в R2. [Порядок проверки и повторного запуска](docs/photos.md#загрузка-в-r2).

## Импорт медиатеки в D1

Первичный [импорт медиатеки](docs/photos.md#импорт-медиатеки-в-d1) выполнен локально и в рабочей D1. Для новой пустой локальной медиатеки после миграций при наличии исходных журналов обработки и загрузки можно выполнить:

```sh
npm run media:build
npx wrangler d1 execute DB --local --file=.data/imagekit/media.sql
```

Команды предназначены для исходного набора из 40 публикаций. Для обычной разработки с ImageKit повторять импорт не требуется.

## Переключение фотографий

Для локального воспроизведения после импорта D1 нужны журналы и обработанные файлы в `.data/imagekit/`.

```sh
npm run media:upload -- --all --local            # заполнить локальную R2 и проверить содержимое
npm run media:switch -- rides/sakartvelo-day-10  # только одна публикация в локальной D1
npm run media:switch -- --all                    # оставшиеся статьи из журнала
```

[Перенос ссылок и порядок деплоя](docs/photos.md#переключение-публикаций). Для обычного запуска повторять команды не нужно. Если нет журналов, можно работать с локальным seed и старым форматом.

## Публикация статьи

1. Откройте [редакцию](https://sakalou.by/admin) и войдите по коду из письма. Доступ к `/admin` и `/api/admin` ограничивает политика Sakalou author. Worker дополнительно проверяет JWT приложения Sakalou Editor. Локально используйте `npm run dev` на localhost с локальными D1 и R2.
2. Создайте статью, выберите раздел, дату и адрес. Добавьте обложку и снимки из медиатеки. HEIF/HEIC можно загружать напрямую. Браузер создаёт версии WebP без EXIF. Укажите alt и при необходимости разрешите показ координат.
3. Сохраните черновик вручную. Текст доступен только в редакции, но загруженные в R2 фотографии сразу доступны по прямым ссылкам.
4. Заполните поля для поиска и соцсетей, проверьте предпросмотр и подтвердите публикацию. Запись появится на сайте без сборки и деплоя. В первой версии редактируются только черновики.

## Архивный способ публикации из .svx

Для старого формата создайте файл в `legacy/src/content/blog/` или `legacy/src/content/rides/`. Имя без расширения станет последним сегментом URL. Используйте строчные латинские буквы, цифры и дефисы. Например, для `legacy/src/content/rides/minsk-brest.svx` подготовьте фотографии в папке `rides/minsk-brest/` на ImageKit. Команда не загружает фотографии и не проверяет их доступность.

```svx
---
title: Из Минска в Брест
date: 2026-07-12
description: Дорога через Мир и Несвиж
image: road.webp
---

Выехал из Минска на рассвете.

<Image file="road.webp" alt="Дорога вдоль поля на рассвете" ratio={[4,3]} />
```

Ставьте `<Image />` отдельным блоком, без пробелов внутри `ratio` и `latlng`. Для велоотчёта `date` — дата поездки. Ссылку на трек можно добавить в поле `track`. Координаты в `latlng` публичны. При необходимости исключите этот атрибут.

Запускайте команды из корня проекта. Разделитель `--` после имени npm-скрипта передаёт флаги утилите.

```sh
# Только проверить файл, без обращения к D1
npm run content:publish -- rides/minsk-brest --dry-run

# Создать запись в локальной D1 и проверить /rides/minsk-brest через npm run dev
npm run content:publish -- rides/minsk-brest

# Обновить локальную версию после правок
npm run content:publish -- rides/minsk-brest --update

# Впервые опубликовать на Worker после авторизации Wrangler
npm run content:publish -- rides/minsk-brest --remote

# Заменить уже опубликованную версию на Worker
npm run content:publish -- rides/minsk-brest --remote --update
```

Для статьи, уже переведённой на R2, используйте `npm run content:publish -- rides/sakartvelo-day-10 --update --media`. Для рабочей D1 добавьте `--remote`. Вариант `--dry-run` проверяет пути по локальному журналу. Все используемые фото должны быть заранее импортированы. Подпись берётся из вставки, alt и координаты — из медиатеки. Обычный `--update` и повторный seed защищены от возврата переключённых статей на ImageKit.

Каждая команда читает текущий файл с диска. Создание не перезаписывает существующий пост. Флаг `--update` заменяет содержимое и метаданные только у опубликованной записи с той же парой категории и slug. Черновики защищены. Смена имени файла создаёт новый адрес, старая запись остаётся в базе.

**Флаг `--remote` публикует сразу в удалённую D1.** Публикацию сразу увидят на `sakalou.by`. Для обновления D1 деплой не требуется. Сохраняйте исходник в Git отдельно. Push в `nuxt` сам по себе не импортирует контент.

## Структура

```
app/                 Vue-приложение: страницы, компоненты, композаблы, стили
  assets/css/        main.css (Tailwind)
  entities/photo/   адаптивные фотографии и выбор вариантов для SEO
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
scripts/            конвертер .svx → JSON, генерация seed и публикация отдельных постов
migrations/         SQL-миграции D1
legacy/              прежний SvelteKit-сайт и .svx-посты (источник для миграции контента)
nuxt.config.ts       конфиг Nuxt и Nitro
wrangler.jsonc       конфиг Cloudflare Workers
```

Классы Tailwind из `nuxt.config.ts` подхватываются через `@source` в `app/assets/css/main.css`: Tailwind сканирует только папку `app/`.

## Деплой

[Миграция 0001](migrations/0001_media_library.sql) применена к рабочей D1 отдельным шагом. Запрос статьи читает новое поле `posts.show_photo_locations`. Команда `npm run db:migrate` работает только с локальной базой.

После push в `nuxt` Cloudflare Workers Builds запускает `npm run build` и публикует Worker `sakalou` командой `npx wrangler --cwd .output deploy`. Этот же Worker доступен на [техническом домене](https://sakalou.jekasokoloff.workers.dev). Сборки остальных веток в Workers Builds отключены.

Версия Node.js для сборки задаётся переменной `NODE_VERSION` в Cloudflare. При обновлении сверяйте её с `.node-version`. Секреты хранятся в Cloudflare. Миграции D1 применяются отдельно от деплоя.

Для ручной публикации из корня проекта выполните обе команды.

```sh
npm run build
npx wrangler --cwd .output deploy
```

GitHub Pages и его workflow отключены.

## План миграции

1. ✅ Каркас Nuxt + Cloudflare, шапка, футер, тема, крошки, страницы-заглушки
2. ✅ D1 + Drizzle, таблица `posts`
3. ✅ Конвертер `legacy/src/content/**/*.svx` → JSON (Tiptap/ProseMirror)
4. ✅ Публичные страницы на данных из D1 с теми же URL, og-теги
5. ✅ Деплой на Cloudflare с ImageKit, публикация отдельных `.svx` и переключение домена `sakalou.by`
6. [Медиатека, перенос фотографий из ImageKit в R2 и загрузка альбомов](docs/photos.md)
7. ✅ Редактор Tiptap в админке под Cloudflare Access
8. GPX и карта
9. Теги, поиск, блоки рекомендаций
