import type { TrackLink } from '../../shared/trackLinks';
import type { TrackData, Corrections } from '../../shared/admin/tracks';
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
    status: text('status', { enum: ['draft', 'published', 'unpublished'] }).notNull(),
    editorRevision: text('editor_revision').notNull(),
    firstPublishedAt: integer('first_published_at', { mode: 'timestamp' }),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (t) => [
    check('posts_status', sql`${t.status} in ('draft','published','unpublished')`),
    uniqueIndex('posts_category_slug_idx').on(t.category, t.slug),
    uniqueIndex('posts_revision_idx').on(t.editorRevision)
  ]
);

export const postVersions = sqliteTable(
  'post_versions',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    postId: integer('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    slot: text('slot', { enum: ['draft', 'current', 'previous'] }).notNull(),
    publishedAt: integer('published_at', { mode: 'timestamp' }),
    title: text('title').notNull(),
    description: text('description').notNull(),
    seoTitle: text('seo_title'),
    seoDescription: text('seo_description'),
    socialTitle: text('social_title'),
    socialDescription: text('social_description'),
    /** Дата статьи или поездки, `YYYY-MM-DD`. */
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
    /** Тело поста: ProseMirror JSON (см. `shared/content/doc.ts`). */
    body: text('body', { mode: 'json' }).$type<Doc>().notNull(),
    trackOverrides: text('track_overrides', { mode: 'json' })
      .$type<Corrections>()
      .notNull()
      .default({}),
    trackLinks: text('track_links', { mode: 'json' }).$type<TrackLink[]>().notNull().default([])
  },
  (t) => [
    uniqueIndex('post_versions_slot_idx').on(t.postId, t.slot),
    check('versions_slot', sql`${t.slot} in ('draft','current','previous')`),
    check('versions_locations', sql`${t.showPhotoLocations} IN (0, 1)`),
    index('versions_cover_idx').on(t.coverPhotoId),
    index('versions_album_idx').on(t.albumId)
  ]
);

export const postPhotoUsages = sqliteTable(
  'post_photo_usages',
  {
    photoId: text('photo_id')
      .notNull()
      .references(() => photos.id, { onDelete: 'restrict' }),
    versionId: integer('version_id')
      .notNull()
      .references(() => postVersions.id, { onDelete: 'cascade' })
  },
  (t) => [
    primaryKey({ columns: [t.photoId, t.versionId] }),
    index('usages_version_idx').on(t.versionId)
  ]
);

export type PhotoRow = typeof photos.$inferSelect;
export type PhotoVariantRow = typeof photoVariants.$inferSelect;
export type AlbumRow = typeof albums.$inferSelect;
export type PostRow = typeof posts.$inferSelect;

export const tracks = sqliteTable('tracks', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  data: text('data', { mode: 'json' }).$type<TrackData>().notNull(),
  createdAt: createdAt()
});

export const versionTracks = sqliteTable(
  'version_tracks',
  {
    versionId: integer('version_id')
      .notNull()
      .references(() => postVersions.id, { onDelete: 'cascade' }),
    trackId: text('track_id')
      .notNull()
      .references(() => tracks.id, { onDelete: 'restrict' }),
    position: integer('position').notNull()
  },
  (t) => [
    primaryKey({ columns: [t.versionId, t.position] }),
    uniqueIndex('track_versions_idx').on(t.trackId, t.versionId)
  ]
);
