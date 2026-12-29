import { and, asc, desc, eq, isNull, isNotNull, or, sql } from 'drizzle-orm';
import { createError } from 'h3';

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
  filter: { album?: string; view?: string; q?: string; offset: number; limit?: number }
) {
  const { album, view, q, offset, limit = 24 } = filter;
  const trash = view === 'trash';
  const items = db
    .select({ id: photos.id, alt: photos.alt, caption: albumPhotos.caption })
    .from(photos)
    .leftJoin(
      albumPhotos,
      and(eq(albumPhotos.photoId, photos.id), eq(albumPhotos.albumId, album || ''))
    )
    .where(
      and(
        trash ? isNotNull(photos.deletedAt) : isNull(photos.deletedAt),
        album ? isNotNull(albumPhotos.photoId) : undefined,
        view === 'unused' ? unusedPhoto : undefined
      )
    )
    .orderBy(
      album ? asc(albumPhotos.sortOrder) : trash ? desc(photos.deletedAt) : desc(photos.createdAt),
      desc(photos.id)
    );
  // SQLite LIKE не учитывает регистр кириллицы. Для поиска берём только ID и alt.
  const rows = q
    ? (await items)
        .filter((r) => r.alt.toLowerCase().includes(q.toLowerCase()))
        .slice(offset, offset + limit + 1)
    : await items.limit(limit + 1).offset(offset);
  const ids = rows.slice(0, limit).map((r) => r.id);
  const map = await loadPhotos(db, new Set(ids), undefined, trash);
  return {
    items: ids.flatMap((id, i) => {
      const photo = map[id];
      return photo ? [{ ...photo, caption: rows[i]?.caption }] : [];
    }),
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

export function listAlbums(db: Db) {
  return db
    .select({
      id: albums.id,
      parentId: albums.parentId,
      title: albums.title,
      description: albums.description,
      coverPhotoId: albums.coverPhotoId,
      count: sql<number>`(select count(*) from album_photos where album_id=albums.id)`
    })
    .from(albums)
    .orderBy(albums.title);
}
