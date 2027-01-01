import { overrides } from './tracks';
import { maxTracks } from '../../../shared/admin/tracks';
import { isArticleLink } from '../../../shared/content/link';
import { youtubeId } from '../../../shared/content/youtube';
import { createError } from 'h3';
import { z } from 'zod';
import { and, eq, inArray, sql } from 'drizzle-orm';

import type { Db } from '../../utils/db';
import {
  posts,
  tracks,
  versionTracks,
  postVersions as versions,
  postPhotoUsages
} from '../../db/schema';
import { loadPhotos } from '../../db/queries/photos';
import { photoIds, publicationError } from '../../../shared/admin/article';
import type { DocNode } from '../../../shared/content/doc';

const photoId = z.string().regex(/^p_[a-zA-Z0-9_-]{1,70}$/);

const marks = z.union([
  z.object({ type: z.enum(['bold', 'italic', 'strike', 'code']) }),
  z.object({
    type: z.literal('link'),
    attrs: z.object({
      href: z.string().refine(isArticleLink),
      target: z
        .string()
        .nullish()
        .transform((value) => (value === '_blank' ? ('_blank' as const) : null))
    })
  })
]);

const inline = z.union([
  z.object({
    type: z.literal('text'),
    text: z.string().min(1),
    marks: z.array(marks).max(4).optional()
  }),
  z.object({ type: z.literal('hardBreak') })
]);

const paragraph = z.object({ type: z.literal('paragraph'), content: z.array(inline).optional() });

const heading = z.object({
  type: z.literal('heading'),
  attrs: z.object({ level: z.union([z.literal(2), z.literal(3)]) }),
  content: z.array(inline).optional()
});

const photo = z.object({
  type: z.literal('photo'),
  attrs: z.object({ photoId, caption: z.string().max(1000).optional() })
});

const block: z.ZodType<DocNode> = z.lazy(() =>
  z.union([
    paragraph,
    heading,
    photo,
    z.object({
      type: z.literal('youtube'),
      attrs: z.object({
        id: z.string().regex(youtubeId),
        title: z.string(),
        horizontal: z.boolean()
      })
    }),
    z.object({ type: z.literal('horizontalRule') }),
    z.object({
      type: z.enum(['orderedList', 'bulletList', 'listItem', 'blockquote']),
      attrs: z.object({ start: z.number().int().positive().optional() }).optional(),
      content: z.array(block)
    })
  ])
);

const title = z.string().trim().max(240);
const description = z.string().trim().max(2000);

const input = z.object({
  id: z.number().int().positive().optional(),
  editorRevision: z.string().uuid().optional(),
  category: z.enum(['rides', 'blog']),
  slug: z
    .string()
    .max(160)
    .regex(/^(?:[a-z0-9]+(?:-[a-z0-9]+)*)?$/),
  title,
  creationId: z.uuid().optional(),
  date: z.iso.date(),
  description,
  seoTitle: title,
  seoDescription: description,
  socialTitle: title,
  socialDescription: description,
  showPhotoLocations: z.boolean(),
  coverPhotoId: photoId.nullable(),
  trackIds: z
    .array(z.uuid())
    .max(maxTracks)
    .refine((ids) => new Set(ids).size === ids.length),
  trackOverrides: overrides,
  trackLinks: z.array(
    z.object({ url: z.string().trim().max(2048), label: z.string().trim().max(100) })
  ),
  body: z.object({ type: z.literal('doc'), content: z.array(block) }),
  publish: z.boolean()
});

function missingAlt() {
  return createError({
    statusCode: 422,
    message: 'Заполните описания фотографий и обложки в медиатеке перед публикацией.'
  });
}

export async function saveArticle(db: Db, data: unknown) {
  const parsed = input.safeParse(data);
  if (!parsed.success)
    throw createError({
      statusCode: 422,
      message: 'Проверьте поля и формат документа: ' + parsed.error.issues[0]?.path.join('.')
    });
  const { id, editorRevision, publish, creationId, ...form } = parsed.data;
  if (form.trackIds.length) {
    if (
      (await db.select({ id: tracks.id }).from(tracks).where(inArray(tracks.id, form.trackIds)))
        .length !== form.trackIds.length
    )
      throw createError({ statusCode: 422, message: 'Один из треков недоступен.' });
  } else if (Object.keys(form.trackOverrides).length)
    throw createError({ statusCode: 422, message: 'Для статистики нужен трек.' });
  const issue = publicationError(form);
  if (publish && issue) throw createError({ statusCode: 422, message: issue });
  const ids = photoIds(form.body);
  const all = new Set(ids);
  if (form.coverPhotoId) all.add(form.coverPhotoId);
  const available = await loadPhotos(db, all);
  if (Object.keys(available).length !== all.size)
    throw createError({ statusCode: 422, message: 'Одна из фотографий недоступна' });
  if (publish && Object.values(available).some((photo) => !photo.alt.trim())) throw missingAlt();

  // Только INSERT может принять идентификатор первой попытки. При повторе
  // уникальный индекс прервёт batch до любых изменений версий.
  const initialKey = !id && !publish ? creationId : undefined;
  const revision = initialKey ?? crypto.randomUUID();
  const address = { category: form.category, slug: form.slug || 'draft-' + revision };
  const returning = {
    id: posts.id,
    slug: posts.slug,
    editorRevision: posts.editorRevision,
    status: posts.status
  };
  if (id && !editorRevision) throw conflict();
  const write = id
    ? db
        .update(posts)
        .set({
          ...address,
          editorRevision: revision,
          updatedAt: new Date(),
          ...(publish
            ? {
                status: 'published' as const,
                firstPublishedAt: sql`case when status='draft' then unixepoch() else first_published_at end`
              }
            : {})
        })
        .where(
          and(
            eq(posts.id, id),
            eq(posts.editorRevision, editorRevision ?? ''),
            sql`(status='draft' or (category=${address.category} and slug=${address.slug}))`
          )
        )
        .returning(returning)
    : db
        .insert(posts)
        .values({
          ...address,
          editorRevision: revision,
          status: publish ? 'published' : 'draft',
          firstPublishedAt: publish ? new Date() : null
        })
        .returning(returning);

  // Все последующие записи зависят от успеха первой, в том числе очистка истории.
  const owner = sql`SELECT id FROM posts WHERE editor_revision=${revision}`;
  const owned = sql`post_id IN (${owner})`;
  const slot = publish ? 'current' : 'draft';
  const clearDraft = db.delete(versions).where(and(owned, eq(versions.slot, 'draft')));
  const rotate = [
    db.delete(versions).where(and(owned, eq(versions.slot, 'previous'))),
    db
      .update(versions)
      .set({ slot: 'previous' })
      .where(and(owned, eq(versions.slot, 'current')))
  ] as const;
  const source = publish ? 'previous' : 'current';
  const version = db.insert(versions).select(sql`
    SELECT NULL,p.id,${slot},${publish ? sql`unixepoch()` : null},
      ${form.title},${form.description},${form.seoTitle},${form.seoDescription},
      ${form.socialTitle},${form.socialDescription},${form.date},coalesce(v.cover,''),
      ${form.coverPhotoId},v.album_id,${Number(form.showPhotoLocations)},NULL,${JSON.stringify(form.body)},${JSON.stringify(form.trackOverrides)},${JSON.stringify(form.trackLinks)}
    FROM (${owner}) p LEFT JOIN post_versions v ON v.post_id=p.id AND v.slot=${source}
  `);
  const attachments = db.insert(versionTracks).select(sql`
    SELECT v.id, refs.value, refs.key FROM post_versions v CROSS JOIN json_each(${JSON.stringify(form.trackIds)}) refs
    WHERE v.post_id IN (${owner}) AND v.slot=${slot}`);
  const usages = db.insert(postPhotoUsages).select(sql`
    SELECT refs.value,v.id FROM post_versions v CROSS JOIN json_each(${JSON.stringify(ids)}) refs
    WHERE v.post_id IN (${owner}) AND v.slot=${slot}`);
  try {
    const [rows] = await db.batch([
      write,
      clearDraft,
      ...(publish ? rotate : []),
      version,
      usages,
      attachments
    ]);
    if (!rows[0]) throw conflict();
    return { ...rows[0], replayed: false };
  } catch (err) {
    if (
      initialKey &&
      /UNIQUE constraint failed: posts/i.test(String(err) + ' ' + String((err as Error).cause))
    ) {
      const [existing] = await db
        .select(returning)
        .from(posts)
        .where(and(eq(posts.editorRevision, initialKey), eq(posts.status, 'draft')));
      if (existing) return { ...existing, replayed: true };
    }
    if ((String(err) + String((err as Error).cause)).includes('missing photo alt'))
      throw missingAlt();
    if (String((err as Error).cause).includes('photo in trash'))
      throw createError({
        statusCode: 409,
        message: 'Фотография перемещена в корзину. Восстановите её перед сохранением.'
      });
    if (
      /UNIQUE constraint failed: posts.category/i.test(
        String(err) + ' ' + String((err as Error).cause)
      )
    )
      throw createError({ statusCode: 409, message: 'Этот адрес уже занят.' });
    throw err;
  }
}

function conflict() {
  return createError({
    statusCode: 409,
    data: { code: 'revision' },
    message:
      'Запись изменилась или её адрес уже закреплён. Проверьте актуальную версию в другой вкладке.'
  });
}

const actionSchema = z.object({
  id: z.number().int().positive(),
  editorRevision: z.uuid(),
  action: z.enum(['discard', 'restore', 'unpublish', 'republish'])
});

export async function changePublication(db: Db, data: unknown) {
  const parsed = actionSchema.safeParse(data);
  if (!parsed.success)
    throw createError({ statusCode: 400, message: 'Проверьте действие и версию записи' });
  const { id, editorRevision, action } = parsed.data;
  const revision = crypto.randomUUID();
  const draft = sql`exists(select 1 from post_versions where post_id=${id} and slot='draft')`;
  // Возврат снятой статьи не создаёт версию. Проверяем alt прямо в UPDATE.
  const incomplete = sql`exists (
    select 1 from post_versions v join photos f on
      (f.id=v.cover_photo_id or f.id in (select photo_id from post_photo_usages where version_id=v.id))
    where v.post_id=${id} and v.slot='current' and trim(f.alt)=''
  )`;
  const conditions = {
    unpublish: eq(posts.status, 'published'),
    republish: and(eq(posts.status, 'unpublished'), sql`not ${incomplete}`),
    discard: draft,
    restore: sql`not ${draft} and exists(select 1 from post_versions where post_id=${id} and slot='previous')`
  };
  const write = db
    .update(posts)
    .set({
      editorRevision: revision,
      updatedAt: new Date(),
      status:
        action === 'unpublish' ? 'unpublished' : action === 'republish' ? 'published' : undefined
    })
    .where(
      and(
        eq(posts.id, id),
        eq(posts.editorRevision, editorRevision),
        sql`status!='draft'`,
        conditions[action]
      )
    )
    .returning({ id: posts.id });
  const owned = sql`post_id in (select id from posts where editor_revision=${revision})`;
  const [rows] = await db.batch([
    write,
    ...(action === 'discard'
      ? [db.delete(versions).where(and(owned, eq(versions.slot, 'draft')))]
      : action === 'restore'
        ? [
            db.insert(versions)
              .select(sql`SELECT NULL,post_id,'draft',NULL,title,description,seo_title,seo_description,
     social_title,social_description,date,cover,cover_photo_id,album_id,show_photo_locations,track_url,body,track_overrides,track_links
     FROM post_versions WHERE ${owned} AND slot='previous'`),
            db.insert(versionTracks)
              .select(sql`SELECT d.id,t.track_id,t.position FROM version_tracks t
     JOIN post_versions h ON h.id=t.version_id JOIN post_versions d ON d.post_id=h.post_id
     WHERE h.slot='previous' AND d.slot='draft' AND h.post_id IN (SELECT id FROM posts WHERE editor_revision=${revision})`),
            db.insert(postPhotoUsages).select(sql`SELECT u.photo_id,d.id FROM post_photo_usages u
     JOIN post_versions h ON h.id=u.version_id JOIN post_versions d ON d.post_id=h.post_id
     WHERE h.slot='previous' AND d.slot='draft' AND h.post_id IN (SELECT id FROM posts WHERE editor_revision=${revision})`)
          ]
        : [])
  ]);
  if (!rows[0] && action === 'republish') {
    const [post] = await db
      .select({ id: posts.id })
      .from(posts)
      .where(and(eq(posts.id, id), eq(posts.editorRevision, editorRevision), incomplete));
    if (post) throw missingAlt();
  }
  if (!rows[0]) throw conflict();
  return rows[0];
}
