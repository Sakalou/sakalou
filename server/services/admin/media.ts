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

const albumAction = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('save'),
    id: key.optional(),
    title: z.string().trim().min(1).max(240),
    description: z.string().trim().max(2000),
    parentId: key.nullable()
  }),
  z.object({ type: z.literal('delete'), id: key }),
  z.object({ type: z.literal('add'), id: key, ids: z.array(key).min(1).max(500) }),
  z.object({ type: z.literal('remove'), id: key, ids: z.array(key).min(1).max(500) }),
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
        const ids = sql`(select value from json_each(${JSON.stringify(action.ids)}))`;
        await db.batch([
          db
            .update(albums)
            .set({ coverPhotoId: null })
            .where(and(target, sql`cover_photo_id in ${ids}`)),
          db.delete(albumPhotos).where(and(member, sql`photo_id in ${ids}`))
        ]);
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
