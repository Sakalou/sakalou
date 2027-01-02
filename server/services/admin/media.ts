import { and, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { createError } from 'h3';
import { z } from 'zod';

import { albums, albumPhotos, photos } from '../../db/schema';
import { unusedPhoto } from '../../db/queries/media';
import type { Db } from '../../utils/db';

const key = z.string().min(1).max(150);
const edit = z.object({ alt: z.string().trim().max(500), visible: z.boolean() });

const photoAction = z.object({
  revision: z.number().int(),
  action: z.discriminatedUnion('type', [
    edit.extend({ type: z.literal('edit') }),
    z.object({ type: z.literal('trash') }),
    z.object({ type: z.literal('restore') })
  ])
});

function conflict(message: string) {
  return createError({ statusCode: 409, message });
}

export async function changePhoto(db: Db, id: string, body: unknown) {
  const parsed = photoAction.safeParse(body);
  if (!parsed.success)
    throw createError({ statusCode: 422, message: 'Проверьте описание и параметры фотографии' });
  const { revision, action } = parsed.data;
  const [result] = await db
    .update(photos)
    .set({
      updatedAt: sql`max(updated_at+1,unixepoch())`,
      ...(action.type === 'edit'
        ? {
            alt: action.alt,
            locationVisible: sql`lat is not null and lng is not null and ${Number(action.visible)}`
          }
        : { deletedAt: action.type === 'trash' ? new Date() : null })
    })
    .where(
      and(
        eq(photos.id, id),
        sql`updated_at=${revision}`,
        action.type === 'restore' ? isNotNull(photos.deletedAt) : isNull(photos.deletedAt),
        action.type === 'trash' ? unusedPhoto : undefined
      )
    )
    .returning({ id: photos.id, revision: sql<number>`updated_at` })
    .catch((err: Error) => {
      if ((String(err) + String(err.cause)).includes('published photo requires alt'))
        throw conflict('Нельзя удалить описание фотографии из опубликованной статьи.');
      throw err;
    });
  if (!result) throw conflict('Фотография изменилась или используется. Откройте её заново.');
  return result;
}

const selection = z.object({ id: key, ids: z.array(key).min(1).max(500) });

// Один и тот же упорядоченный список связей для диалога и проверки внутри DELETE.
function removalSnapshot(id: string, ids: string[], includeParent = false) {
  const root = includeParent ? sql`parent_id` : sql`id`;
  return sql`(
    WITH RECURSIVE branch(id) AS (
      SELECT ${root} FROM albums WHERE id = ${id}
      UNION ALL
      SELECT a.id FROM albums a JOIN branch b ON a.parent_id = b.id
    )
    SELECT json_group_array(json_array(album_id, title, photo_id, parent_id)) FROM (
      SELECT p.album_id, a.title, p.photo_id, a.parent_id
      FROM branch b JOIN albums a ON a.id = b.id JOIN album_photos p ON p.album_id = b.id
      WHERE p.photo_id IN (SELECT value FROM json_each(${JSON.stringify(ids)}))
      ORDER BY p.album_id, p.photo_id
    )
  )`;
}

const removalRows = z.array(z.tuple([key, z.string(), key, key.nullable()]));

function affectedAlbums(snapshot: string, root: string, expected: number) {
  const rows = removalRows.parse(JSON.parse(snapshot));
  const affected = new Map<string, string>();
  let count = 0;
  for (const [albumId, title] of rows) {
    if (albumId === root) count++;
    affected.set(albumId, title);
  }

  if (count !== expected) throw conflict('Состав альбома изменился. Обновите список.');
  return affected;
}

export async function previewRemoval(db: Db, body: unknown) {
  const parsed = selection.safeParse(body);
  if (!parsed.success)
    throw createError({ statusCode: 422, message: 'Проверьте выбранные снимки' });

  const { id, ids } = parsed.data;
  const [plan] = await db
    .select({
      title: albums.title,
      parentId: albums.parentId,
      snapshot: sql<string>`${removalSnapshot(id, ids)}`,
      extended: sql<
        string | null
      >`case when ${albums.parentId} is not null then ${removalSnapshot(id, ids, true)} end`
    })
    .from(albums)
    .where(eq(albums.id, id));
  if (!plan) throw conflict('Альбом недоступен. Обновите список.');

  const count = new Set(ids).size;
  const branch = affectedAlbums(plan.snapshot, id, count);
  const children = [...branch].filter(([key]) => key !== id).map(([, title]) => title);
  const result = { title: plan.title, snapshot: plan.snapshot, children };
  if (!plan.parentId || !plan.extended) return { ...result, parent: null };

  const extended = affectedAlbums(plan.extended, plan.parentId, count);
  const title = extended.get(plan.parentId);
  if (!title) throw conflict('Родительский альбом недоступен. Обновите список.');
  extended.delete(plan.parentId);
  for (const albumId of branch.keys()) extended.delete(albumId);

  return { ...result, parent: { title, snapshot: plan.extended, others: [...extended.values()] } };
}

const albumAction = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('save'),
    id: key.optional(),
    title: z.string().trim().min(1).max(240),
    description: z.string().trim().max(2000),
    parentId: key.nullable()
  }),
  z.object({ type: z.literal('delete'), id: key }),
  selection.extend({ type: z.literal('add') }),
  selection.extend({
    type: z.literal('remove'),
    snapshot: z.string().min(1),
    includeParent: z.boolean().default(false)
  }),
  z.object({ type: z.literal('cover'), id: key, photoId: key.nullable() }),
  z.object({
    type: z.literal('item'),
    id: key,
    photoId: key,
    caption: z.string().max(1000),
    position: z.number().int().positive()
  })
]);

export async function changeAlbum(db: Db, body: unknown) {
  const parsed = albumAction.safeParse(body);
  if (!parsed.success)
    throw createError({ statusCode: 422, message: 'Проверьте параметры альбома' });
  const action = parsed.data;
  const id = action.id ?? 'a_' + crypto.randomUUID();
  const target = eq(albums.id, id);
  const member = eq(albumPhotos.albumId, id);
  const missing = () => conflict('Альбом или фото недоступны. Обновите список.');
  try {
    switch (action.type) {
      case 'save': {
        const { title, description, parentId } = action;
        if (parentId === id) throw conflict('Альбом не может содержать сам себя');
        const values = { title, description: description || null, parentId, updatedAt: new Date() };
        if (!action.id) await db.insert(albums).values({ id, ...values });
        else if (
          !(await db.update(albums).set(values).where(target).returning({ id: albums.id })).length
        )
          throw missing();
        break;
      }
      case 'delete':
        if (!(await db.delete(albums).where(target).returning({ id: albums.id })).length)
          throw missing();
        break;
      case 'add':
        await db.insert(albumPhotos).select(sql`
 SELECT ${id},j.value,coalesce((select max(sort_order) from album_photos where album_id=${id}),0)+100*(j.key+1),NULL,unixepoch()
 FROM json_each(${JSON.stringify([...new Set(action.ids)])}) j WHERE true
 ON CONFLICT(album_id,photo_id) DO NOTHING`);
        break;
      case 'remove': {
        const { ids, snapshot } = action;
        const removed = await db.delete(albumPhotos).where(sql`
          (album_id, photo_id) IN (
            SELECT json_extract(value, '$[0]'), json_extract(value, '$[2]')
            FROM json_each(${snapshot})
            WHERE ${removalSnapshot(id, ids, action.includeParent)} = ${snapshot}
          )
        `);
        if (!removed.meta.changes)
          throw conflict(
            'Состав альбомов изменился. Проверьте выбор и подтвердите удаление заново.'
          );
        break;
      }
      case 'cover': {
        const [changed] = await db
          .update(albums)
          .set({ coverPhotoId: action.photoId })
          .where(
            and(
              target,
              action.photoId
                ? sql`exists(select 1 from album_photos where album_id=${id} and photo_id=${action.photoId})`
                : undefined
            )
          )
          .returning({ id: albums.id });
        if (!changed) throw missing();
        break;
      }
      case 'item': {
        const rows = await db
          .select({ id: albumPhotos.photoId })
          .from(albumPhotos)
          .where(member)
          .orderBy(albumPhotos.sortOrder);
        const ids = rows.map((r) => r.id);
        const index = ids.indexOf(action.photoId);
        if (index < 0 || action.position > ids.length) throw missing();
        const previous = JSON.stringify(ids);
        ids.splice(index, 1);
        ids.splice(action.position - 1, 0, action.photoId);
        // Порядок сверяем до записи, чтобы не затереть параллельное добавление.
        const order = Object.fromEntries(ids.map((photo, i) => [photo, (i + 1) * 100]));
        const changed = await db
          .update(albumPhotos)
          .set({
            sortOrder: sql`json_extract(${JSON.stringify(order)},'$.'||photo_id)`,
            caption: sql`case when photo_id=${action.photoId} then ${action.caption || null} else caption end`
          })
          .where(
            and(
              member,
              sql`(select json_group_array(photo_id) from (select photo_id from album_photos where album_id=${id} order by sort_order))=${previous}`
            )
          );
        if (!changed.meta.changes) throw missing();
        break;
      }
    }
  } catch (e) {
    const reason = String((e as Error).cause);
    if (reason.includes('album hierarchy cycle'))
      throw conflict('Нельзя перенести альбом в его дочерний альбом.');
    if (reason.includes('photo in trash') || reason.includes('FOREIGN KEY')) throw missing();
    throw e;
  }
  return { id };
}

// Повтор неудачного файла должен сохранить его место перед уже загруженным соседом.
export function attachUpload(db: Db, albumId: string, photoId: string, before?: string) {
  const anchor = sql`(select sort_order from album_photos where album_id=${albumId} and photo_id=${before ?? null})`;
  const end = sql`(select coalesce(max(sort_order),0)+100 from album_photos where album_id=${albumId})`;

  return [
    ...(before
      ? [
          db
            .update(albumPhotos)
            .set({ sortOrder: sql`sort_order+100` })
            .where(and(eq(albumPhotos.albumId, albumId), sql`sort_order>=${anchor}`))
        ]
      : []),
    db
      .insert(albumPhotos)
      .values({ albumId, photoId, sortOrder: before ? sql`coalesce(${anchor}-100,${end})` : end })
  ];
}
