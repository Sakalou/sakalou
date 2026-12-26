import { totals } from '../../../shared/admin/tracks';
import { loadPhotos } from './photos';
import { and, desc, eq } from 'drizzle-orm';

import type { DocNode } from '../../../shared/content/doc';
import type { Db } from '../../utils/db';
import { posts, tracks, versionTracks as vt, postVersions as v } from '../schema';

const previewColumns = {
  category: posts.category,
  slug: posts.slug,
  title: v.title,
  description: v.description,
  date: v.date,
  cover: v.cover,
  coverPhotoId: v.coverPhotoId
};

/** Опубликованные посты, новые сверху. */
export async function listPublishedPosts(
  db: Db,
  { category, limit }: { category?: Category; limit?: number } = {}
) {
  const query = db
    .select(previewColumns)
    .from(posts)
    .innerJoin(v, and(eq(v.postId, posts.id), eq(v.slot, 'current')))
    .where(and(eq(posts.status, 'published'), category ? eq(posts.category, category) : undefined))
    .orderBy(desc(v.date), desc(posts.id));

  const rows = await (limit ? query.limit(limit) : query);
  const covers = await loadPhotos(
    db,
    new Set(rows.flatMap((row) => (row.coverPhotoId ? [row.coverPhotoId] : [])))
  );
  return rows.map((row) => ({
    ...row,
    coverPhoto: row.coverPhotoId ? covers[row.coverPhotoId] : undefined
  }));
}

// У старых документов ImageKit координаты находятся в самом JSON, в том числе во вложенных блоках.
function collectPhotos(nodes: DocNode[], ids: Set<string>, visible: boolean) {
  for (const node of nodes) {
    if (node.type === 'photo') {
      if ('photoId' in node.attrs) ids.add(node.attrs.photoId);
      else if (!visible) delete node.attrs.latlng;
    }
    if ('content' in node && node.content) collectPhotos(node.content, ids, visible);
  }
}

export async function findPublishedPostBySlug(db: Db, category: Category, slug: string) {
  const [post] = await db
    .select({
      ...previewColumns,
      seoTitle: v.seoTitle,
      seoDescription: v.seoDescription,
      socialTitle: v.socialTitle,
      socialDescription: v.socialDescription,
      versionId: v.id,
      trackOverrides: v.trackOverrides,
      trackLinks: v.trackLinks,
      body: v.body,
      showPhotoLocations: v.showPhotoLocations
    })
    .from(posts)
    .innerJoin(v, and(eq(v.postId, posts.id), eq(v.slot, 'current')))
    .where(and(eq(posts.status, 'published'), eq(posts.category, category), eq(posts.slug, slug)))
    .limit(1);

  if (!post) return undefined;
  const { showPhotoLocations, versionId, trackOverrides, ...detail } = post;
  const files =
    category === 'rides'
      ? await db
          .select({ data: tracks.data })
          .from(vt)
          .innerJoin(tracks, eq(tracks.id, vt.trackId))
          .where(eq(vt.versionId, versionId))
      : [];
  const stats = files.length ? { ...totals(files), ...trackOverrides } : undefined;
  const ids = new Set<string>();
  if (detail.coverPhotoId) ids.add(detail.coverPhotoId);
  collectPhotos(detail.body.content, ids, showPhotoLocations);
  return {
    ...detail,
    stats,
    photos: await loadPhotos(db, ids, { showLocations: showPhotoLocations })
  };
}

export function listPublishedPostUrls(db: Db) {
  return db
    .select({ category: posts.category, slug: posts.slug })
    .from(posts)
    .innerJoin(v, and(eq(v.postId, posts.id), eq(v.slot, 'current')))
    .where(eq(posts.status, 'published'))
    .orderBy(posts.category, posts.slug);
}

export async function publishedTrackIds(db: Db, slug: string) {
  const rows = await db
    .select({ id: vt.trackId })
    .from(posts)
    .innerJoin(v, and(eq(v.postId, posts.id), eq(v.slot, 'current')))
    .innerJoin(vt, eq(vt.versionId, v.id))
    .where(and(eq(posts.category, 'rides'), eq(posts.status, 'published'), eq(posts.slug, slug)))
    .orderBy(vt.position);
  return rows.map((t) => t.id);
}
