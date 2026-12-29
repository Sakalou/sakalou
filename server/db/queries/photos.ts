import { and, eq, inArray, isNull, isNotNull, sql } from 'drizzle-orm';

import type { PhotoMap } from '../../../shared/types/photo';
import type { Db } from '../../utils/db';
import { photos, photoVariants, posts, postVersions, postPhotoUsages } from '../schema';

export async function loadPhotos(
  db: Db,
  ids: Set<string>,
  context?: { showLocations: boolean },
  trashOnly = false
): Promise<PhotoMap> {
  const result: PhotoMap = Object.create(null);
  const keys = [...ids];
  for (let i = 0; i < keys.length; i += 90) {
    const rows = await db
      .select({
        id: photos.id,
        alt: photos.alt,
        width: photos.width,
        height: photos.height,
        thumbhash: photos.thumbhash,
        takenAt: photos.takenAt,
        lat: photos.lat,
        lng: photos.lng,
        visible: photos.locationVisible,
        variant: {
          storageKey: photoVariants.storageKey,
          width: photoVariants.width,
          height: photoVariants.height
        }
      })
      .from(photos)
      .innerJoin(photoVariants, eq(photos.id, photoVariants.photoId))
      .where(
        and(
          inArray(photos.id, keys.slice(i, i + 90)),
          trashOnly ? isNotNull(photos.deletedAt) : isNull(photos.deletedAt)
        )
      )
      .orderBy(photoVariants.width);
    for (const { id, alt, width, height, thumbhash, takenAt, lat, lng, visible, variant } of rows) {
      const photo = (result[id] ??= {
        id,
        alt,
        width,
        height,
        thumbhash,
        variants: [],
        ...(context && takenAt ? { takenAt: takenAt.toISOString() } : {}),
        ...(context?.showLocations && visible && lat !== null && lng !== null
          ? { location: { lat, lng } }
          : {})
      });
      photo.variants.push(variant);
    }
  }
  for (const id of ids) if (!result[id]) console.warn('Missing published photo', id);
  return result;
}

/** Фото из опубликованного текста. Обложка и галерея имеют собственные связи. */
export function listPublishedPostPhotos(db: Db, postId: number) {
  const visible = and(eq(postVersions.showPhotoLocations, true), eq(photos.locationVisible, true));

  return db
    .select({
      id: photos.id,
      alt: photos.alt,
      width: photos.width,
      height: photos.height,
      thumbhash: photos.thumbhash,
      lat: sql<number | null>`case when ${visible} then ${photos.lat} end`,
      lng: sql<number | null>`case when ${visible} then ${photos.lng} end`
    })
    .from(postPhotoUsages)
    .innerJoin(postVersions, eq(postVersions.id, postPhotoUsages.versionId))
    .innerJoin(posts, eq(posts.id, postVersions.postId))
    .innerJoin(photos, eq(photos.id, postPhotoUsages.photoId))
    .where(
      and(
        eq(posts.id, postId),
        eq(posts.status, 'published'),
        eq(postVersions.slot, 'current'),
        isNull(photos.deletedAt)
      )
    );
}
