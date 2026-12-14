- Стек: Nuxt 4 (`app/` + `server/`), Nitro preset `cloudflare_module`, Tailwind 4. Старый SvelteKit-сайт и `.svx`-контент лежат в `legacy/` до завершения миграции (ветка `nuxt`).
- Run `npm run lint` to check formatting and lint; `npm run format` to fix formatting.
- Start the dev server with `npm run dev`.
- Run `npm run check` for type checking (`nuxt typecheck`).
- Схема БД: `server/db/schema.ts`; после правок `npm run db:generate`, затем `npm run db:migrate` (локальная D1 в `.wrangler/`).
- Контент пока берётся из `legacy/src/content/*.svx`: `npm run content:seed` конвертирует его (`scripts/content/svx.ts`) и грузит в локальную D1. Формат тела поста описан в `shared/content/doc.ts`.
- Сборка под Cloudflare: `npm run build`, предпросмотр: `npm run preview`.
- Локально нужен Node >= 24.15 (часть зависимостей линтера требует); в `.npmrc` включён `engine-strict`.

- При разработке следуй [архитектурным соглашениям](docs/architecture.md).
