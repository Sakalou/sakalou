import { sql } from 'drizzle-orm';
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import type { Doc } from '../../shared/content/doc';

export const posts = sqliteTable(
  'posts',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    category: text('category', { enum: ['rides', 'blog'] }).notNull(),
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    /** Дата публикации, `YYYY-MM-DD`. */
    date: text('date').notNull(),
    /** Имя файла обложки внутри `{category}/{slug}/` на ImageKit. */
    cover: text('cover').notNull(),
    trackUrl: text('track_url'),
    status: text('status', { enum: ['draft', 'published'] })
      .notNull()
      .default('published'),
    /** Тело поста: ProseMirror JSON (см. `shared/content/doc.ts`). */
    body: text('body', { mode: 'json' }).$type<Doc>().notNull(),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .notNull()
      .default(sql`(unixepoch())`),
    updatedAt: integer('updated_at', { mode: 'timestamp' })
      .notNull()
      .default(sql`(unixepoch())`)
  },
  (table) => [
    uniqueIndex('posts_category_slug_idx').on(table.category, table.slug),
    index('posts_category_date_idx').on(table.category, table.date)
  ]
);

export type PostRow = typeof posts.$inferSelect;
