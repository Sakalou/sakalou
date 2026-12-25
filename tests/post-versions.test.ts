import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { getPlatformProxy } from 'wrangler';
import type { D1Database } from '@cloudflare/workers-types';
import { drizzle } from 'drizzle-orm/d1';
import * as schema from '../server/db/schema';
import { saveArticle, changePublication } from '../server/services/admin/posts';
import { getEditorArticle, listAdminPosts } from '../server/db/queries/adminPosts';
import { findPublishedPostBySlug, listPublishedPostUrls } from '../server/db/queries/posts';

test('Миграция, изоляция черновика и одна предыдущая публикация', async (t) => {
  const proxy = await getPlatformProxy<{ DB: D1Database }>({
    persist: false,
    remoteBindings: false,
    envFiles: []
  });
  t.after(() => proxy.dispose());
  const binding = proxy.env.DB;
  const db = drizzle(binding, { schema });
  async function migrate(name: string) {
    const sql = readFileSync(`migrations/${name}.sql`, 'utf8');
    await binding.batch(
      sql
        .split('--> statement-breakpoint')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => binding.prepare(s))
    );
  }
  for (const name of ['0000_create_posts', '0001_media_library', '0002_post_editor'])
    await migrate(name);
  await binding.batch([
    binding.prepare(
      "INSERT INTO photos(id,alt,width,height,thumbhash) VALUES ('p_test','Снимок',100,100,'test')"
    ),
    binding.prepare(
      "INSERT INTO photo_variants(photo_id,storage_key,width,height,size_bytes) VALUES ('p_test','test.webp',100,100,100)"
    ),
    binding.prepare(`INSERT INTO posts(category,slug,title,description,date,cover,body,cover_photo_id,status)
 VALUES ('rides','test','Первая','Описание','2026-01-01','','{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Текст"}]},{"type":"photo","attrs":{"photoId":"p_test"}}]}','p_test','published'),
 ('blog','second','Черновик','','2026-01-02','','{"type":"doc","content":[]}',NULL,'draft')`),
    binding.prepare(
      "INSERT INTO post_photo_usages(photo_id,post_id,version) VALUES('p_test',1,'published')"
    )
  ]);
  await migrate('0003_post_versions');
  const read = async () => (await getEditorArticle(db, 1)).article;
  const publicPost = () => findPublishedPostBySlug(db, 'rides', 'test');
  const act = async (action: string) => changePublication(db, { ...(await read()), action });
  const first = await read();
  assert.equal((await getEditorArticle(db, 2)).hasDraft, true);
  assert.equal((await publicPost())?.title, 'Первая');
  const newDraft = {
    ...first,
    id: undefined,
    editorRevision: undefined,
    slug: '',
    title: '',
    creationId: crypto.randomUUID(),
    coverPhotoId: null,
    body: { type: 'doc', content: [{ type: 'paragraph' }] },
    publish: false
  };
  const created = await saveArticle(db, newDraft);
  const retry = await saveArticle(db, newDraft);
  assert.equal(retry.id, created.id);
  assert.equal(retry.replayed, true);
  const list = await listAdminPosts(db);
  assert.equal(list.length, 3);
  assert.equal(list.find((p) => p.id === created.id)?.title, 'Без названия');
  const empty = (await getEditorArticle(db, created.id)).article;
  assert.equal(empty.title, '');
  assert.equal(empty.slug, '');
  await assert.rejects(saveArticle(db, { ...empty, publish: true }), { statusCode: 422 });
  const links = {
    type: 'paragraph',
    content: ['_blank', null].map((target) => ({
      type: 'text',
      text: target ? 'Новая вкладка' : 'Текущая вкладка',
      marks: [{ type: 'link', attrs: { href: '/blog/test', target } }]
    }))
  };
  const body = { ...first.body, content: [...first.body.content, links] };
  await saveArticle(db, { ...first, body, title: 'Вторая', publish: false });
  assert.deepEqual((await read()).body.content.at(-1), links);
  await assert.rejects(saveArticle(db, { ...first, publish: true }), { statusCode: 409 });
  assert.equal((await publicPost())?.title, 'Первая');
  await act('unpublish');
  assert.equal(await publicPost(), undefined);
  assert.deepEqual(await listPublishedPostUrls(db), []);
  await act('republish');
  assert.equal((await publicPost())?.title, 'Первая');
  assert.equal((await read()).title, 'Вторая');
  await assert.rejects(saveArticle(db, { ...(await read()), slug: 'new', publish: true }), {
    statusCode: 409
  });
  await saveArticle(db, { ...(await read()), publish: true });
  assert.deepEqual((await publicPost())?.body.content.at(-1), links);
  await saveArticle(db, { ...(await read()), title: 'Третья', publish: true });
  await act('restore');
  assert.equal((await read()).title, 'Вторая');
  assert.equal((await publicPost())?.title, 'Третья');
  await assert.rejects(act('restore'), { statusCode: 409 });
  assert.equal((await db.select().from(schema.postPhotoUsages)).length, 3);
  await act('discard');
  assert.equal((await read()).title, 'Третья');
  assert.equal((await db.select().from(schema.postPhotoUsages)).length, 2);
  assert.deepEqual((await binding.prepare('PRAGMA foreign_key_check').all()).results, []);
});
