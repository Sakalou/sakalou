import { and, desc, eq } from 'drizzle-orm';

import type { DocNode } from '../../../shared/content/doc';
import type { Db } from '../../utils/db';
import { posts } from '../schema';

const previewColumns = {
  category: posts.category,
  slug: posts.slug,
  title: posts.title,
  description: posts.description,
  date: posts.date,
  cover: posts.cover
};

/** Опубликованные посты, новые сверху. */
export function listPublishedPosts(
  db: Db,
  { category, limit }: { category?: Category; limit?: number } = {}
) {
  const query = db
    .select(previewColumns)
    .from(posts)
    .where(and(eq(posts.status, 'published'), category ? eq(posts.category, category) : undefined))
    .orderBy(desc(posts.date), desc(posts.id));

  return limit ? query.limit(limit) : query;
}

// У старых документов ImageKit координаты находятся в самом JSON, в том числе во вложенных блоках.
function omitPhotoLocations(nodes: DocNode[]) {
  for (const node of nodes) {
    if (node.type === 'photo') delete node.attrs.latlng;
    if ('content' in node && node.content) omitPhotoLocations(node.content);
  }
}

export async function findPublishedPostBySlug(db: Db, category: Category, slug: string) {
  const [post] = await db
    .select({
      ...previewColumns,
      trackUrl: posts.trackUrl,
      body: posts.body,
      showPhotoLocations: posts.showPhotoLocations
    })
    .from(posts)
    .where(and(eq(posts.status, 'published'), eq(posts.category, category), eq(posts.slug, slug)))
    .limit(1);

  if (!post) return undefined;
  const { showPhotoLocations, ...detail } = post;
  if (!showPhotoLocations) omitPhotoLocations(detail.body.content);
  return detail;
}

export function listPublishedPostUrls(db: Db) {
  return db
    .select({ category: posts.category, slug: posts.slug })
    .from(posts)
    .where(eq(posts.status, 'published'))
    .orderBy(posts.category, posts.slug);
}
