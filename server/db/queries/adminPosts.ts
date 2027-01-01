import { and, asc, count, desc, eq, ne, sql } from 'drizzle-orm';

import { ADMIN_PAGE_SIZE, pagination } from '../../../shared/utils/pagination';
import { matchingPostIds } from '../../utils/postSearch';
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

interface ListOptions {
  category: Category;
  page: number;
  q: string;
  sort: 'updated' | 'newest' | 'oldest';
  status: 'all' | 'changed' | 'published' | 'unpublished' | 'draft';
}

export async function listAdminPosts(db: Db, { category, page, q, sort, status }: ListOptions) {
  const section = eq(posts.category, category);
  let matches = section;
  if (q) {
    // SQLite lower() не приводит кириллицу к нижнему регистру, а D1 ограничивает длину GLOB.
    const candidates = await db
      .select({ id: posts.id, title: v.title, slug: posts.slug })
      .from(posts)
      .innerJoin(v, workingVersion)
      .where(section);
    const ids = matchingPostIds(candidates, q);
    matches = sql`${section} and ${posts.id} in (select value from json_each(${JSON.stringify(ids)}))`;
  }

  const selected =
    status === 'all'
      ? undefined
      : status === 'changed'
        ? and(eq(v.slot, 'draft'), ne(posts.status, 'draft'))
        : eq(posts.status, status);
  const order = sort === 'oldest' ? asc : desc;

  const [rows, groups] = await db.batch([
    db
      .select({
        id: posts.id,
        title: v.title,
        category: posts.category,
        slug: posts.slug,
        date: v.date,
        status: posts.status,
        slot: v.slot,
        coverPhotoId: v.coverPhotoId
      })
      .from(posts)
      .innerJoin(v, workingVersion)
      .where(and(matches, selected))
      .orderBy(order(sort === 'updated' ? posts.updatedAt : v.date), order(posts.id))
      .limit(ADMIN_PAGE_SIZE)
      .offset((page - 1) * ADMIN_PAGE_SIZE),
    db
      .select({ status: posts.status, slot: v.slot, total: count() })
      .from(posts)
      .innerJoin(v, workingVersion)
      .where(matches)
      .groupBy(posts.status, v.slot)
  ]);

  const counts = { all: 0, draft: 0, published: 0, unpublished: 0, changed: 0 };
  for (const group of groups) {
    counts.all += group.total;
    counts[group.status] += group.total;
    if (group.slot === 'draft' && group.status !== 'draft') counts.changed += group.total;
  }

  const covers = await loadPhotos(
    db,
    new Set(rows.flatMap((r) => (r.coverPhotoId ? [r.coverPhotoId] : [])))
  );
  const items = rows.map(({ coverPhotoId, slot, ...post }) => ({
    ...post,
    title: post.title || 'Без названия',
    hasDraft: slot === 'draft',
    coverPhoto: coverPhotoId ? covers[coverPhotoId] : undefined
  }));

  return { items, counts, pagination: pagination(page, ADMIN_PAGE_SIZE, counts[status]) };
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
