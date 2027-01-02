import { count, and, asc, desc, eq, isNull, isNotNull, or, sql } from 'drizzle-orm';
import { createError } from 'h3';

import { ADMIN_PAGE_SIZE, MEDIA_PAGE_SIZE, pagination } from '../../../shared/utils/pagination';
import type { Db } from '../../utils/db';
import {
  photos,
  photoVariants,
  albums,
  albumPhotos,
  posts,
  postVersions,
  postPhotoUsages
} from '../schema';
import { loadPhotos } from './photos';

export const unusedPhoto = sql`not exists(select 1 from post_photo_usages where photo_id=photos.id)
 and not exists(select 1 from post_versions where cover_photo_id=photos.id)
 and not exists(select 1 from albums where cover_photo_id=photos.id)
 and not exists(select 1 from album_photos where photo_id=photos.id)`;

export async function listMedia(
  db: Db,
  filter: {
    page?: number;
    album?: string;
    destination?: string;
    view?: string;
    q?: string;
    offset: number;
    limit?: number;
  }
) {
  const { album, destination, view, q, page } = filter;
  const limit = page ? MEDIA_PAGE_SIZE : (filter.limit ?? ADMIN_PAGE_SIZE);
  const offset = page ? (page - 1) * limit : filter.offset;
  const trash = view === 'trash';
  const membership = and(eq(albumPhotos.photoId, photos.id), eq(albumPhotos.albumId, album || ''));
  const conditions = and(
    trash ? isNotNull(photos.deletedAt) : isNull(photos.deletedAt),
    album ? isNotNull(albumPhotos.photoId) : undefined,
    view === 'unused' ? unusedPhoto : undefined
  );
  const items = db
    .select({
      id: photos.id,
      alt: photos.alt,
      caption: albumPhotos.caption,
      ...(destination
        ? {
            inDestination:
              sql<boolean>`exists(select 1 from album_photos dest where dest.album_id=${destination} and dest.photo_id=photos.id)`.mapWith(
                Boolean
              )
          }
        : {}),
      revision: sql<number>`photos.updated_at`,
      hasLocation: sql<boolean>`photos.lat is not null and photos.lng is not null`.mapWith(Boolean),
      visible: photos.locationVisible
    })
    .from(photos)
    .leftJoin(albumPhotos, membership)
    .where(conditions)
    .orderBy(
      album ? asc(albumPhotos.sortOrder) : trash ? desc(photos.deletedAt) : desc(photos.createdAt),
      desc(photos.id)
    );
  // SQLite LIKE не учитывает регистр кириллицы. Фильтруем до загрузки вариантов.
  const allRows = q ? await items : undefined;
  const term = q?.toLowerCase() ?? '';
  const matches = allRows?.filter((r) => r.alt.toLowerCase().includes(term));
  const rows = matches
    ? matches.slice(offset, offset + limit + 1)
    : await items.limit(limit + 1).offset(offset);

  // Галерея и панель редактора запрашивают порции по offset без подсчёта страниц.
  const countMissing = page && album && !destination;
  let missingAlt: number | undefined;
  let total = matches?.length;
  if (countMissing && allRows) {
    missingAlt = allRows.filter((row) => !row.alt.trim()).length;
  }

  if (page && total === undefined) {
    const [result] = await db
      .select({
        total: count(),
        ...(countMissing
          ? { missingAlt: sql<number>`count(*) filter (where trim(${photos.alt})='')` }
          : {})
      })
      .from(photos)
      .leftJoin(albumPhotos, membership)
      .where(conditions);
    total = result?.total ?? 0;
    missingAlt = result?.missingAlt;
  }
  const pageRows = rows.slice(0, limit);
  const map = await loadPhotos(db, new Set(pageRows.map((r) => r.id)), undefined, trash);
  return {
    items: pageRows.flatMap((row) => {
      const photo = map[row.id];
      // Описание и GPS должны соответствовать одной ревизии для редактирования.
      return photo ? [{ ...photo, ...row, visible: row.hasLocation && row.visible }] : [];
    }),
    pagination: page ? pagination(page, limit, total ?? 0) : undefined,
    missingAlt,
    more: rows.length > limit
  };
}

export async function getMediaPhoto(db: Db, id: string) {
  const [photo] = await db
    .select({
      id: photos.id,
      alt: photos.alt,
      width: photos.width,
      height: photos.height,
      takenAt: photos.takenAt,
      createdAt: photos.createdAt,
      deletedAt: photos.deletedAt,
      hasLocation: sql<boolean>`lat is not null and lng is not null`.mapWith(Boolean),
      visible: photos.locationVisible,
      revision: sql<number>`updated_at`
    })
    .from(photos)
    .where(eq(photos.id, id));
  if (!photo) throw createError({ statusCode: 404, message: 'Фотография не найдена' });
  const [variants, usages, memberships] = await db.batch([
    db
      .select({
        width: photoVariants.width,
        height: photoVariants.height,
        sizeBytes: photoVariants.sizeBytes
      })
      .from(photoVariants)
      .where(eq(photoVariants.photoId, id))
      .orderBy(photoVariants.width),
    db
      .select({
        id: posts.id,
        title: postVersions.title,
        status: posts.status,
        slot: postVersions.slot,
        cover: sql<boolean>`coalesce(${postVersions.coverPhotoId}=${id},0)`.mapWith(Boolean),
        body: sql<boolean>`${postPhotoUsages.photoId} is not null`.mapWith(Boolean)
      })
      .from(postVersions)
      .innerJoin(posts, eq(posts.id, postVersions.postId))
      .leftJoin(
        postPhotoUsages,
        and(eq(postPhotoUsages.versionId, postVersions.id), eq(postPhotoUsages.photoId, id))
      )
      .where(or(eq(postVersions.coverPhotoId, id), isNotNull(postPhotoUsages.photoId))),
    db
      .select({
        id: albums.id,
        title: albums.title,
        caption: albumPhotos.caption,
        cover: sql<boolean>`coalesce(${albums.coverPhotoId}=${id},0)`.mapWith(Boolean),
        position: sql<number | null>`case when ${albumPhotos.photoId} is not null then
 (select count(*) from album_photos a where a.album_id=albums.id and a.sort_order<=album_photos.sort_order) end`
      })
      .from(albums)
      .leftJoin(albumPhotos, and(eq(albums.id, albumPhotos.albumId), eq(albumPhotos.photoId, id)))
      .where(or(eq(albums.coverPhotoId, id), isNotNull(albumPhotos.photoId)))
  ]);
  return { ...photo, variants, usages, memberships };
}

export async function listAlbums(db: Db, withCovers = false) {
  const rows = await db
    .select({
      id: albums.id,
      parentId: albums.parentId,
      title: albums.title,
      description: albums.description,
      coverPhotoId: albums.coverPhotoId,
      createdAt: albums.createdAt,
      previewId: withCovers
        ? sql<
            string | null
          >`coalesce(albums.cover_photo_id, (select photo_id from album_photos where album_id=albums.id order by sort_order, photo_id desc limit 1))`
        : sql<null>`null`,
      count: sql<number>`(select count(*) from album_photos where album_id=albums.id)`
    })
    .from(albums)
    .orderBy(albums.title);

  const covers = await loadPhotos(
    db,
    new Set(rows.flatMap((row) => (row.previewId ? [row.previewId] : [])))
  );

  return rows.map(({ previewId, ...album }) => ({
    ...album,
    cover: previewId ? covers[previewId] : undefined
  }));
}
