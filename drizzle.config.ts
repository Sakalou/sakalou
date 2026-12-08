import { defineConfig } from 'drizzle-kit';

// Только генерация SQL-миграций; применяются они через `wrangler d1 migrations apply`.
export default defineConfig({
  dialect: 'sqlite',
  schema: './server/db/schema.ts',
  out: './migrations'
});
