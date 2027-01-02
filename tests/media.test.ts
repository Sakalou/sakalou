import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import type { D1Database, R2Bucket } from '@cloudflare/workers-types';
import { drizzle } from 'drizzle-orm/d1';

import * as schema from '../server/db/schema';
import { listMedia, getMediaPhoto, listAlbums } from '../server/db/queries/media';
import { uploadPhoto } from '../server/services/admin/uploadPhoto';
import { createStorage } from '../server/storage';
import { byCaptureTime, readMetadata } from '../app/features/media/prepare';
import { changeAlbum, changePhoto, previewRemoval } from '../server/services/admin/media';

test('Альбомы, приватность и защита связанных фото от удаления', async (t) => {
  const proxy = await getPlatformProxy<{ DB: D1Database; MEDIA: R2Bucket }>({
    persist: false,
    remoteBindings: false,
    envFiles: []
  });
  t.after(() => proxy.dispose());
  const binding = proxy.env.DB;
  const db = drizzle(binding, { schema });
  for (const name of readdirSync('migrations')
    .filter((n) => n.endsWith('.sql'))
    .sort()) {
    const statements = readFileSync('migrations/' + name, 'utf8')
      .split('--> statement-breakpoint')
      .map((s) => s.trim())
      .filter(Boolean);
    await binding.batch(statements.map((s) => binding.prepare(s)));
  }
  for (const id of ['p_a', 'p_b', 'p_c']) {
    await db.insert(schema.photos).values({
      id,
      alt: 'Велосипед',
      width: 100,
      height: 100,
      lat: 50,
      lng: 27,
      thumbhash: 'test',
      locationVisible: false
    });
    await db
      .insert(schema.photoVariants)
      .values({ photoId: id, storageKey: id + '.webp', width: 100, height: 100, sizeBytes: 500 });
  }
  const photo = () => getMediaPhoto(db, 'p_a');
  const act = async (type: string) =>
    changePhoto(db, 'p_a', { revision: (await photo()).revision, action: { type } });
  const list = async (album: string) =>
    (await listMedia(db, { album, offset: 0 })).items.map((p) => p.id);
  const initial = await photo();
  assert.equal(initial.hasLocation, true);
  assert.equal('lat' in initial, false);
  await changePhoto(db, 'p_a', {
    revision: initial.revision,
    action: { type: 'edit', visible: true, alt: 'Площадь' }
  });
  assert.equal((await photo()).visible, true);
  await assert.rejects(
    changePhoto(db, 'p_a', { revision: initial.revision, action: { type: 'trash' } }),
    { statusCode: 409 }
  );
  assert.equal((await listMedia(db, { offset: 0, q: 'плоЩАдь' })).items.length, 1);
  const album = { type: 'save', title: 'Поездка', description: '', parentId: null };
  const { id } = await changeAlbum(db, album);
  const child = await changeAlbum(db, { ...album, title: 'День', parentId: id });
  await assert.rejects(changeAlbum(db, { ...album, id, parentId: child.id }), { statusCode: 409 });
  const add = { type: 'add', id, ids: ['p_a', 'p_b', 'p_c'] };
  await changeAlbum(db, add);
  await changeAlbum(db, add);
  const previews = await listAlbums(db, true);
  assert.equal(previews.find((a) => a.id === id)?.cover?.id, 'p_a');
  assert.equal(previews.find((a) => a.id === child.id)?.cover, undefined);
  assert.equal((await listAlbums(db)).find((a) => a.id === id)?.cover, undefined);
  const firstPage = await listMedia(db, { album: id, offset: 0, limit: 2 });
  assert.deepEqual(
    firstPage.items.map((item) => item.id),
    ['p_a', 'p_b']
  );
  assert.equal(firstPage.more, true);
  const numbered = await listMedia(db, { album: id, offset: 0, page: 1 });
  assert.equal(numbered.pagination?.total, 3);
  assert.equal(numbered.pagination?.pageSize, 48);
  assert.equal(firstPage.pagination, undefined);
  const filtered = await listMedia(db, { album: id, q: 'плоЩАдь', offset: 0, page: 1 });
  assert.equal(filtered.pagination?.total, 1);
  const expanded = await listMedia(db, { album: id, offset: 0, limit: 48 });
  assert.deepEqual(
    expanded.items.map((item) => item.id),
    add.ids
  );
  assert.equal(expanded.more, false);
  await t.test('Импорт отмечает только снимки, уже добавленные в выбранный альбом', async () => {
    const source = { album: id, destination: child.id, page: 1, offset: 0 };
    assert.ok(numbered.items.every((photo) => !('inDestination' in photo)));
    await changeAlbum(db, { ...add, id: child.id, ids: ['p_a'] });
    const result = await listMedia(db, source);
    assert.deepEqual(
      result.items.map((photo) => photo.inDestination),
      [true, false, false]
    );
    assert.equal(result.missingAlt, undefined);
    await changeAlbum(db, { ...add, id: child.id });
    assert.ok((await listMedia(db, source)).items.every((photo) => photo.inDestination));
    assert.deepEqual(await list(id), add.ids);
    assert.deepEqual(await list(child.id), add.ids);
  });
  await changeAlbum(db, { type: 'item', id, photoId: 'p_a', position: 3, caption: 'Финиш' });
  assert.deepEqual(await list(id), ['p_b', 'p_c', 'p_a']);
  assert.deepEqual(await list(child.id), add.ids);
  assert.equal((await photo()).memberships.find((m) => m.id === id)?.caption, 'Финиш');
  await changeAlbum(db, { type: 'cover', id, photoId: 'p_a' });
  assert.equal((await listAlbums(db, true)).find((a) => a.id === id)?.cover?.id, 'p_a');
  await assert.rejects(act('trash'), { statusCode: 409 });
  await changeAlbum(db, { type: 'delete', id });
  assert.equal((await listAlbums(db))[0]?.parentId, null);
  const remove = async (id: string, ids: string[]) => {
    const { snapshot } = await previewRemoval(db, { id, ids });
    await changeAlbum(db, { type: 'remove', id, ids, snapshot });
  };

  await remove(child.id, ['p_a']);
  await act('trash');
  assert.equal((await listMedia(db, { view: 'trash', offset: 0 })).items.length, 1);
  await assert.rejects(changeAlbum(db, { ...add, id: child.id }), { statusCode: 409 });
  await act('restore');
  assert.equal((await listMedia(db, { view: 'unused', offset: 0 })).items.length, 1);
  const batchAlbum = await changeAlbum(db, { ...album, title: 'Пачка' });

  const storage = createStorage(proxy.env.MEDIA);
  const image = Buffer.from('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==', 'base64');

  function upload(
    uploadId = crypto.randomUUID(),
    before?: string,
    albumId = batchAlbum.id,
    target = storage
  ) {
    const meta = {
      uploadId,
      albumId,
      before,
      location: [50, 27],
      visible: true,
      takenAt: null,
      thumbhash: 'AAAAAAAAAAAA'
    };
    return uploadPhoto(db, target, [
      { name: 'meta', data: Buffer.from(JSON.stringify(meta)) },
      { name: 'image', data: image }
    ]);
  }

  await t.test('Чужой файл того же размера по ключу R2 остаётся без изменений', async () => {
    const other = crypto.randomUUID();
    const key = 'photos/p_' + other + '/1.webp';
    await storage.put(key, Buffer.alloc(image.length), 'image/webp');
    const original = await storage.head(key);
    await assert.rejects(upload(other), { statusCode: 409 });
    assert.deepEqual(await storage.head(key), original);
    assert.deepEqual(await list(batchAlbum.id), []);
  });

  const token = crypto.randomUUID();
  await t.test('После потери ответа R2 повтор завершает загрузку без дубликатов', async () => {
    const interrupted: typeof storage = {
      ...storage,
      async put(...args) {
        assert.ok(await storage.put(...args));
        throw new Error('Потерян ответ R2');
      }
    };
    const id = 'p_' + token;
    const key = 'photos/' + id + '/1.webp';
    await assert.rejects(upload(token, undefined, batchAlbum.id, interrupted), /Потерян ответ R2/);
    assert.ok(await storage.head(key));
    assert.equal(
      await binding.prepare('SELECT id FROM photos WHERE id = ?').bind(id).first(),
      null
    );
    assert.equal((await upload(token)).id, id);
    assert.equal((await upload(token)).id, id);
    assert.deepEqual(await list(batchAlbum.id), [id]);
    assert.ok(await storage.head(key));
  });

  const a = await upload(token);
  assert.equal(a.alt, '');
  assert.equal('lat' in a, false);
  assert.equal((await getMediaPhoto(db, a.id)).visible, true);
  assert.equal((await upload(token)).id, a.id);
  const c = await upload();
  const d = await upload();
  const b = await upload(undefined, c.id);
  assert.deepEqual(await list(batchAlbum.id), [a.id, b.id, c.id, d.id]);
  const invalid = crypto.randomUUID();
  await assert.rejects(upload(invalid, undefined, 'missing'), { statusCode: 422 });
  assert.equal(await storage.head('photos/p_' + invalid + '/1.webp'), null);
  assert.equal((await listMedia(db, { view: 'unused', offset: 0 })).items.length, 1);
  const missingCount = async () =>
    (await listMedia(db, { album: batchAlbum.id, offset: 0, page: 1 })).missingAlt;
  assert.ok((await listAlbums(db, true)).every((album) => !('missingAlt' in album)));
  assert.equal((await listMedia(db, { album: batchAlbum.id, offset: 0 })).missingAlt, undefined);
  assert.equal(await missingCount(), 4);
  const [pending] = (await listMedia(db, { album: batchAlbum.id, offset: 0 })).items;
  assert.ok(pending);
  assert.equal(pending.id, a.id);
  assert.equal(pending.hasLocation, true);
  assert.equal(pending.visible, true);
  assert.equal('lat' in pending || 'lng' in pending || 'location' in pending, false);
  const saved = await changePhoto(db, a.id, {
    revision: pending.revision,
    action: { type: 'edit', alt: 'Перевал', visible: false }
  });
  assert.equal((await getMediaPhoto(db, a.id)).alt, 'Перевал');
  assert.equal((await getMediaPhoto(db, a.id)).visible, false);

  assert.equal(await missingCount(), 3);
  const search = await listMedia(db, { album: batchAlbum.id, offset: 0, page: 1, q: 'перевал' });
  assert.equal(search.pagination?.total, 1);
  assert.equal(search.missingAlt, 3);
  assert.ok(saved.revision > pending.revision);
  await assert.rejects(
    changePhoto(db, a.id, {
      revision: pending.revision,
      action: { type: 'edit', alt: 'Старая правка', visible: true }
    }),
    { statusCode: 409 }
  );
  await changePhoto(db, a.id, {
    revision: saved.revision,
    action: { type: 'edit', alt: 'Вид с перевала', visible: false }
  });
  assert.equal((await getMediaPhoto(db, a.id)).alt, 'Вид с перевала');
  assert.equal(await missingCount(), 3);

  await t.test('Вложенные подборки, перенос и подтверждение удаления по всей ветке', async () => {
    const root = await changeAlbum(db, { ...album, title: 'Маршрут' });
    const day = await changeAlbum(db, { ...album, title: 'День', parentId: root.id });
    const best = await changeAlbum(db, { ...album, title: 'Лучшие', parentId: day.id });
    const other = await changeAlbum(db, { ...album, title: 'Другая поездка' });
    const target = await changeAlbum(db, { ...album, title: 'Подборка', parentId: other.id });
    const addTo = (id: string, ids: string[]) => changeAlbum(db, { type: 'add', id, ids });
    const cover = (id: string) => changeAlbum(db, { type: 'cover', id, photoId: b.id });

    await addTo(root.id, [c.id, a.id]);
    await changeAlbum(db, {
      type: 'item',
      id: root.id,
      photoId: a.id,
      position: 2,
      caption: 'Дом'
    });
    await addTo(best.id, [b.id, a.id, b.id]);
    await addTo(best.id, [b.id]);
    const loaded = await upload(undefined, undefined, best.id);
    assert.deepEqual(await list(root.id), [c.id, a.id, b.id, loaded.id]);
    assert.deepEqual(await list(day.id), [b.id, a.id, loaded.id]);
    assert.deepEqual(await list(best.id), await list(day.id));
    const memberships = (await getMediaPhoto(db, a.id)).memberships;
    assert.equal(memberships.find((m) => m.id === root.id)?.caption, 'Дом');
    assert.equal(memberships.find((m) => m.id === day.id)?.caption, null);

    await remove(best.id, [loaded.id]);
    assert.deepEqual(await list(best.id), [b.id, a.id]);
    assert.deepEqual(await list(day.id), [b.id, a.id, loaded.id]);
    assert.deepEqual(await list(root.id), [c.id, a.id, b.id, loaded.id]);

    await addTo(target.id, [a.id]);
    await changeAlbum(db, { ...album, id: day.id, title: 'День', parentId: target.id });
    assert.deepEqual(await list(root.id), [c.id, a.id, b.id, loaded.id]);
    assert.deepEqual(await list(target.id), [a.id, b.id, loaded.id]);
    assert.deepEqual(await list(other.id), await list(target.id));

    for (const id of [root.id, other.id, target.id, day.id, best.id]) await cover(id);
    const selection = { id: target.id, ids: [b.id, loaded.id] };
    const plan = await previewRemoval(db, selection);
    assert.deepEqual(plan.children.sort(), ['День', 'Лучшие']);
    await assert.rejects(changeAlbum(db, { type: 'remove', ...selection }), { statusCode: 422 });
    await addTo(best.id, [loaded.id]);
    await assert.rejects(
      changeAlbum(db, { type: 'remove', ...selection, snapshot: plan.snapshot }),
      { statusCode: 409 }
    );
    assert.deepEqual(await list(best.id), [b.id, a.id, loaded.id]);
    assert.equal((await listAlbums(db)).find((r) => r.id === day.id)?.coverPhotoId, b.id);

    await remove(target.id, selection.ids);
    const all = await listAlbums(db);
    for (const id of [target.id, day.id, best.id]) {
      assert.deepEqual(await list(id), [a.id]);
      assert.equal(all.find((r) => r.id === id)?.coverPhotoId, null);
    }
    for (const id of [root.id, other.id]) {
      assert.ok((await list(id)).includes(b.id));
      assert.equal(all.find((r) => r.id === id)?.coverPhotoId, b.id);
    }
    await changeAlbum(db, { type: 'delete', id: best.id });
    assert.deepEqual(await list(day.id), [a.id]);
  });

  await t.test('По галочке удаляем из родителя и соседних подборок, но не выше', async () => {
    const make = async (title: string, parentId: string | null = null) =>
      (await changeAlbum(db, { ...album, title, parentId })).id;
    const root = await make('Все поездки');
    const trip = await make('Поездка', root);
    const day = await make('День', trip);
    const best = await make('Лучшие', day);
    const nearby = await make('Маршрут', trip);
    const stops = await make('Остановки', nearby);
    const empty = await make('Пустой', trip);
    const addTo = (id: string, ids: string[]) => changeAlbum(db, { type: 'add', id, ids });
    await addTo(best, [a.id, b.id]);
    await addTo(stops, [a.id, c.id]);
    await addTo(empty, [c.id]);

    const selection = { id: day, ids: [a.id, b.id] };
    assert.equal((await previewRemoval(db, { ...selection, id: root })).parent, null);
    const plan = await previewRemoval(db, selection);
    assert.deepEqual(plan.children, ['Лучшие']);
    assert.equal(plan.parent?.title, 'Поездка');
    assert.deepEqual(plan.parent?.others.sort(), ['Маршрут', 'Остановки']);
    const extended = { type: 'remove', ...selection, snapshot: plan.parent?.snapshot };
    await assert.rejects(changeAlbum(db, extended), { statusCode: 409 });

    await addTo(nearby, [b.id]);
    await assert.rejects(changeAlbum(db, { ...extended, includeParent: true }), {
      statusCode: 409
    });
    assert.deepEqual(await list(day), [a.id, b.id]);
    await remove(day, [b.id]);
    assert.ok((await list(nearby)).includes(b.id));
    assert.ok((await list(trip)).includes(b.id));

    const single = { id: day, ids: [a.id] };
    const next = await previewRemoval(db, single);
    await changeAlbum(db, { type: 'cover', id: nearby, photoId: a.id });
    await changeAlbum(db, {
      type: 'remove',
      ...single,
      includeParent: true,
      snapshot: next.parent?.snapshot
    });
    for (const id of [best, day, trip, stops, nearby]) assert.ok(!(await list(id)).includes(a.id));
    assert.deepEqual(await list(trip), [b.id, c.id]);
    assert.deepEqual(await list(root), [a.id, b.id, c.id]);
    assert.deepEqual(await list(empty), [c.id]);
    assert.equal((await listAlbums(db)).find((r) => r.id === nearby)?.coverPhotoId, null);

    await addTo(day, [b.id]);
    const moved = await previewRemoval(db, { id: day, ids: [b.id] });
    await changeAlbum(db, { ...album, id: day, title: 'День', parentId: nearby });
    await assert.rejects(
      changeAlbum(db, {
        type: 'remove',
        id: day,
        ids: [b.id],
        includeParent: true,
        snapshot: moved.parent?.snapshot
      }),
      { statusCode: 409 }
    );
    assert.deepEqual(await list(day), [b.id]);
  });

  const [post] = await db
    .insert(schema.posts)
    .values({
      slug: 'test',
      category: 'rides',
      status: 'published',
      editorRevision: crypto.randomUUID()
    })
    .returning();
  assert.ok(post);
  const [version] = await db
    .insert(schema.postVersions)
    .values({
      postId: post.id,
      slot: 'previous',
      title: 'Поездка',
      description: '',
      date: '2026-01-01',
      cover: '',
      body: { type: 'doc', content: [] }
    })
    .returning();
  assert.ok(version);
  await db.insert(schema.postPhotoUsages).values({ versionId: version.id, photoId: 'p_a' });
  assert.equal((await photo()).usages[0]?.slot, 'previous');
  await assert.rejects(act('trash'), { statusCode: 409 });
});

test('Порядок пачки по EXIF с часовыми поясами, без смещения и без времени', () => {
  function entry(wallTime: number, takenAt: string | null = null) {
    return { meta: { wallTime, takenAt, location: null, readError: false } };
  }

  const a = entry(1, '2026-01-02T10:00:00Z');
  const b = entry(2, '2026-01-02T09:00:00Z');
  const undated = entry(Infinity);
  const first = [undated, a, b];
  assert.deepEqual(first.sort(byCaptureTime(first)), [b, a, undated]);
  const c = entry(1);
  const second = [undated, b, c, a];
  assert.deepEqual(second.sort(byCaptureTime(second)), [c, a, b, undated]);
});

test('HEIC с длинным ftyp без GPS отличается от нечитаемого файла', async () => {
  // Пустой блок meta после 52-байтового ftyp.
  const file = Buffer.alloc(64);
  file.writeUInt32BE(52);
  file.write('ftypheic', 4);
  file.write('mif1MiHBMiHAheixMiHEMiPrheicmiaftmap', 16);
  file.writeUInt32BE(12, 52);
  file.write('meta', 56);

  const meta = await readMetadata(file);
  assert.equal(meta.readError, false);
  assert.equal(meta.location, null);

  file.write('xxxx', 8);
  assert.equal((await readMetadata(file)).readError, true);
});
