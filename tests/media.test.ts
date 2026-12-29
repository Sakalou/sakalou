import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import type { D1Database } from '@cloudflare/workers-types';
import { drizzle } from 'drizzle-orm/d1';

import * as schema from '../server/db/schema';
import { listMedia, getMediaPhoto, listAlbums } from '../server/db/queries/media';
import { changeAlbum, changePhoto } from '../server/services/admin/media';

test('Альбомы, приватность и защита связанных фото от удаления', async (t) => {
  const proxy = await getPlatformProxy<{ DB: D1Database }>({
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
  const firstPage = await listMedia(db, { album: id, offset: 0, limit: 2 });
  assert.deepEqual(
    firstPage.items.map((item) => item.id),
    ['p_a', 'p_b']
  );
  assert.equal(firstPage.more, true);
  const expanded = await listMedia(db, { album: id, offset: 0, limit: 48 });
  assert.deepEqual(
    expanded.items.map((item) => item.id),
    add.ids
  );
  assert.equal(expanded.more, false);
  await changeAlbum(db, { ...add, id: child.id });
  await changeAlbum(db, { type: 'item', id, photoId: 'p_a', position: 3, caption: 'Финиш' });
  assert.deepEqual(await list(id), ['p_b', 'p_c', 'p_a']);
  assert.deepEqual(await list(child.id), add.ids);
  assert.equal((await photo()).memberships.find((m) => m.id === id)?.caption, 'Финиш');
  await changeAlbum(db, { type: 'cover', id, photoId: 'p_a' });
  await assert.rejects(act('trash'), { statusCode: 409 });
  await changeAlbum(db, { type: 'delete', id });
  assert.equal((await listAlbums(db))[0]?.parentId, null);
  await changeAlbum(db, { type: 'remove', id: child.id, ids: ['p_a'] });
  await act('trash');
  assert.equal((await listMedia(db, { view: 'trash', offset: 0 })).items.length, 1);
  await assert.rejects(changeAlbum(db, { ...add, id: child.id }), { statusCode: 409 });
  await act('restore');
  assert.equal((await listMedia(db, { view: 'unused', offset: 0 })).items.length, 1);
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
