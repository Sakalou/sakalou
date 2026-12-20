import { and, eq, isNull, sql } from 'drizzle-orm';

import type { Db } from '../../utils/db';
import { photos, postPhotoUsages, posts } from '../schema';

/** Фото из опубликованного текста. Обложка и галерея имеют собственные связи. */
export function listPublishedPostPhotos(db: Db, postId: number) {
  const visible = and(eq(posts.showPhotoLocations, true), eq(photos.locationVisible, true));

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
    .innerJoin(posts, eq(posts.id, postPhotoUsages.postId))
    .innerJoin(photos, eq(photos.id, postPhotoUsages.photoId))
    .where(
      and(
        eq(posts.id, postId),
        eq(posts.status, 'published'),
        eq(postPhotoUsages.version, 'published'),
        isNull(photos.deletedAt)
      )
    );
}
