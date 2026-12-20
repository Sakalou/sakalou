import { z } from 'zod';
import { and, eq, sql } from 'drizzle-orm';
import type { Db } from '../../utils/db';
import { posts, postPhotoUsages } from '../../db/schema';
import { loadPhotos } from '../../db/queries/photos';
import { photoIds, publicationError } from '../../../shared/admin/article';
import type { DocNode } from '../../../shared/content/doc';

const link = z
  .string()
  .max(2048)
  .url()
  .regex(/^https?:\/\//i);
const photoId = z.string().regex(/^p_[a-zA-Z0-9_-]{1,70}$/);
const marks = z.union([
  z.object({ type: z.enum(['bold', 'italic', 'code']) }),
  z.object({ type: z.literal('link'), attrs: z.object({ href: link }) })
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
  attrs: z.object({ level: z.literal(2) }),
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
  title: title.min(1),
  date: z.iso.date(),
  description,
  seoTitle: title,
  seoDescription: description,
  socialTitle: title,
  socialDescription: description,
  showPhotoLocations: z.boolean(),
  coverPhotoId: photoId.nullable(),
  trackUrl: z.union([link, z.literal('')]),
  body: z.object({ type: z.literal('doc'), content: z.array(block) }),
  publish: z.boolean()
});

export async function saveArticle(db: Db, data: unknown) {
  const parsed = input.safeParse(data);
  if (!parsed.success)
    throw createError({
      statusCode: 422,
      message: 'Проверьте поля и формат документа: ' + parsed.error.issues[0]?.path.join('.')
    });
  const { id, editorRevision, publish, ...form } = parsed.data;
  const issue = publicationError(form);
  if (publish && issue) throw createError({ statusCode: 422, message: issue });
  const ids = photoIds(form.body);
  const all = new Set(ids);
  if (form.coverPhotoId) all.add(form.coverPhotoId);
  const available = await loadPhotos(db, all);
  if (Object.keys(available).length !== all.size)
    throw createError({ statusCode: 422, message: 'Одна из фотографий недоступна' });
  const revision = crypto.randomUUID();
  const status = publish ? 'published' : 'draft';
  const values = {
    ...form,
    slug: form.slug || 'draft-' + revision,
    trackUrl: form.trackUrl || null,
    cover: '',
    status,
    editorRevision: revision,
    updatedAt: new Date()
  } as const;
  if (id && !editorRevision)
    throw createError({ statusCode: 409, message: 'Нет версии черновика' });
  const returning = {
    id: posts.id,
    slug: posts.slug,
    editorRevision: posts.editorRevision,
    status: posts.status
  };
  const write = id
    ? db
        .update(posts)
        .set(values)
        .where(
          and(
            eq(posts.id, id),
            eq(posts.status, 'draft'),
            eq(posts.editorRevision, editorRevision ?? '')
          )
        )
        .returning(returning)
    : db.insert(posts).values(values).returning(returning);
  // Уникальная ревизия связывает обе операции с успешной записью, включая первую вставку.
  const owner = sql`SELECT id FROM posts WHERE editor_revision=${revision}`;
  try {
    const [rows] = await db.batch([
      write,
      db.delete(postPhotoUsages).where(sql`post_id IN (${owner}) AND version='draft'`),
      db
        .insert(postPhotoUsages)
        .select(
          sql`SELECT refs.value,owner.id,${status} FROM (${owner}) AS owner CROSS JOIN json_each(${JSON.stringify(ids)}) AS refs`
        )
    ]);
    if (!rows[0])
      throw createError({
        statusCode: 409,
        message: 'Черновик изменён в другой вкладке или уже опубликован.'
      });
    return rows[0];
  } catch (err) {
    if (
      /UNIQUE constraint failed: posts.category/i.test(
        String(err) + ' ' + String((err as Error).cause)
      )
    )
      throw createError({ statusCode: 409, message: 'Этот адрес уже занят.' });
    throw err;
  }
}
