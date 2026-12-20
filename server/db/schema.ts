import { sql } from 'drizzle-orm';
import {
  type AnySQLiteColumn,
  check,
  primaryKey,
  real,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex
} from 'drizzle-orm/sqlite-core';
import type { Doc } from '../../shared/content/doc';

const createdAt = () =>
  integer('created_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`);
const updatedAt = () =>
  integer('updated_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`);

export const photos = sqliteTable(
  'photos',
  {
    id: text('id').primaryKey(),
    alt: text('alt').notNull(),
    width: integer('width').notNull(),
    height: integer('height').notNull(),
    thumbhash: text('thumbhash').notNull(),
    takenAt: integer('taken_at', { mode: 'timestamp' }),
    lat: real('lat'),
    lng: real('lng'),
    locationVisible: integer('location_visible', { mode: 'boolean' }).notNull().default(true),
    sourceHash: text('source_hash'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: integer('deleted_at', { mode: 'timestamp' })
  },
  (t) => [
    check('photos_alt', sql`length(trim(${t.alt})) > 0`),
    check('photos_dimensions', sql`${t.width} > 0 AND ${t.height} > 0`),
    check('photos_location_visible', sql`${t.locationVisible} IN (0, 1)`),
    check(
      'photos_coordinates',
      sql`(${t.lat} IS NULL AND ${t.lng} IS NULL) OR
    (${t.lat} IS NOT NULL AND ${t.lng} IS NOT NULL AND ${t.lat} BETWEEN -90 AND 90 AND ${t.lng} BETWEEN -180 AND 180)`
    ),
    index('photos_source_hash_idx').on(t.sourceHash),
    index('photos_deleted_created_idx').on(t.deletedAt, t.createdAt),
    index('photos_taken_at_idx').on(t.takenAt)
  ]
);

export const photoVariants = sqliteTable(
  'photo_variants',
  {
    id: integer('id').primaryKey(),
    photoId: text('photo_id')
      .notNull()
      .references(() => photos.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['image'] })
      .notNull()
      .default('image'),
    storageKey: text('storage_key').notNull(),
    width: integer('width').notNull(),
    height: integer('height').notNull(),
    format: text('format', { enum: ['webp'] })
      .notNull()
      .default('webp'),
    sizeBytes: integer('size_bytes').notNull(),
    createdAt: createdAt()
  },
  (t) => [
    check(
      'photo_variants_dimensions',
      sql`${t.width} > 0 AND ${t.height} > 0 AND ${t.sizeBytes} > 0`
    ),
    check('photo_variants_type', sql`${t.kind} = 'image' AND ${t.format} = 'webp'`),
    uniqueIndex('photo_variants_key_idx').on(t.storageKey),
    uniqueIndex('photo_variants_size_idx').on(t.photoId, t.kind, t.width, t.format)
  ]
);

export const albums = sqliteTable(
  'albums',
  {
    id: text('id').primaryKey(),
    parentId: text('parent_id').references((): AnySQLiteColumn => albums.id, {
      onDelete: 'set null'
    }),
    title: text('title').notNull(),
    description: text('description'),
    coverPhotoId: text('cover_photo_id').references(() => photos.id, { onDelete: 'restrict' }),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (t) => [
    check('albums_title', sql`length(trim(${t.title})) > 0`),
    check('albums_parent', sql`${t.parentId} <> ${t.id}`),
    index('albums_parent_idx').on(t.parentId),
    index('albums_cover_idx').on(t.coverPhotoId)
  ]
);

export const albumPhotos = sqliteTable(
  'album_photos',
  {
    albumId: text('album_id')
      .notNull()
      .references(() => albums.id, { onDelete: 'cascade' }),
    photoId: text('photo_id')
      .notNull()
      .references(() => photos.id, { onDelete: 'restrict' }),
    sortOrder: integer('sort_order').notNull(),
    caption: text('caption'),
    createdAt: createdAt()
  },
  (t) => [
    primaryKey({ columns: [t.albumId, t.photoId] }),
    index('album_photos_order_idx').on(t.albumId, t.sortOrder),
    index('album_photos_photo_idx').on(t.photoId)
  ]
);

export const posts = sqliteTable(
  'posts',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    category: text('category', { enum: ['rides', 'blog'] }).notNull(),
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    seoTitle: text('seo_title'),
    seoDescription: text('seo_description'),
    socialTitle: text('social_title'),
    socialDescription: text('social_description'),
    editorRevision: text('editor_revision'),
    /** Дата публикации, `YYYY-MM-DD`. */
    date: text('date').notNull(),
    /** Имя файла обложки внутри `{category}/{slug}/` на ImageKit. */
    cover: text('cover').notNull(),
    coverPhotoId: text('cover_photo_id').references(() => photos.id, { onDelete: 'restrict' }),
    /** Необязательная галерея для лайтбокса, независимая от вставок в тексте. */
    albumId: text('album_id').references(() => albums.id, { onDelete: 'set null' }),
    showPhotoLocations: integer('show_photo_locations', { mode: 'boolean' })
      .notNull()
      .default(true),
    trackUrl: text('track_url'),
    status: text('status', { enum: ['draft', 'published'] })
      .notNull()
      .default('published'),
    /** Тело поста: ProseMirror JSON (см. `shared/content/doc.ts`). */
    body: text('body', { mode: 'json' }).$type<Doc>().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [
    check('posts_show_photo_locations', sql`${table.showPhotoLocations} IN (0, 1)`),
    index('posts_cover_idx').on(table.coverPhotoId),
    index('posts_album_idx').on(table.albumId),
    uniqueIndex('posts_category_slug_idx').on(table.category, table.slug),
    index('posts_category_date_idx').on(table.category, table.date)
  ]
);

/** Одна ссылка на фотографию в каждой версии документа независимо от числа вставок. */
export const postPhotoUsages = sqliteTable(
  'post_photo_usages',
  {
    photoId: text('photo_id')
      .notNull()
      .references(() => photos.id, { onDelete: 'restrict' }),
    postId: integer('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    version: text('version', { enum: ['published', 'draft'] }).notNull()
  },
  (t) => [
    primaryKey({ columns: [t.photoId, t.postId, t.version] }),
    check('post_photo_usages_version', sql`${t.version} IN ('published','draft')`),
    index('post_photo_usages_post_idx').on(t.postId, t.version)
  ]
);

export type PhotoRow = typeof photos.$inferSelect;
export type PhotoVariantRow = typeof photoVariants.$inferSelect;
export type AlbumRow = typeof albums.$inferSelect;
export type PostRow = typeof posts.$inferSelect;
