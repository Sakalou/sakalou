import { and, eq, sql } from 'drizzle-orm';

import type { Db } from '../../utils/db';
import { posts, tracks, versionTracks, postVersions as v } from '../schema';
import { loadPhotos } from './photos';
import { photoIds } from '../../../shared/admin/article';

// Редакция открывает сохранённые изменения, а при их отсутствии — последнюю публикацию.
const workingVersion = and(
  eq(v.postId, posts.id),
  eq(
    v.slot,
    sql`case when exists
  (select 1 from post_versions d where d.post_id=${posts.id} and d.slot='draft')
  then 'draft' else 'current' end`
  )
);

export async function listAdminPosts(db: Db) {
  const rows = await db
    .select({
      id: posts.id,
      title: v.title,
      category: posts.category,
      slug: posts.slug,
      date: v.date,
      updatedAt: posts.updatedAt,
      status: posts.status,
      slot: v.slot,
      editorRevision: posts.editorRevision,
      coverPhotoId: v.coverPhotoId
    })
    .from(posts)
    .innerJoin(v, workingVersion);
  const covers = await loadPhotos(
    db,
    new Set(rows.flatMap((r) => (r.coverPhotoId ? [r.coverPhotoId] : [])))
  );
  return rows.map(({ coverPhotoId, slot, ...post }) => ({
    ...post,
    title: post.title || 'Без названия',
    hasDraft: slot === 'draft',
    coverPhoto: coverPhotoId ? covers[coverPhotoId] : undefined
  }));
}

export async function getEditorArticle(db: Db, id: number) {
  const [row] = await db
    .select({
      id: posts.id,
      category: posts.category,
      slug: posts.slug,
      editorRevision: posts.editorRevision,
      status: posts.status,
      version: v,
      hasPrevious: sql<number>`exists(select 1 from post_versions h where h.post_id=${posts.id} and h.slot='previous')`
    })
    .from(posts)
    .innerJoin(v, workingVersion)
    .where(eq(posts.id, id));
  if (!row) throw createError({ statusCode: 404, message: 'Запись не найдена' });
  const { version, status, hasPrevious, ...identity } = row;
  if (status === 'draft' && identity.slug === 'draft-' + identity.editorRevision)
    identity.slug = '';
  const ids = new Set(photoIds(version.body));
  if (version.coverPhotoId) ids.add(version.coverPhotoId);
  const files = await db
    .select({ id: tracks.id, name: tracks.name, data: tracks.data })
    .from(versionTracks)
    .innerJoin(tracks, eq(tracks.id, versionTracks.trackId))
    .where(eq(versionTracks.versionId, version.id))
    .orderBy(versionTracks.position);
  const article = {
    trackIds: files.map((t) => t.id),
    ...version,
    ...identity,
    seoTitle: version.seoTitle ?? version.title,
    seoDescription: version.seoDescription ?? version.description,
    socialTitle: version.socialTitle ?? version.title,
    socialDescription: version.socialDescription ?? version.description
  };
  return {
    article,
    tracks: files,
    status,
    hasDraft: version.slot === 'draft',
    hasPrevious: !!hasPrevious,
    photos: await loadPhotos(db, ids, { showLocations: version.showPhotoLocations })
  };
}
