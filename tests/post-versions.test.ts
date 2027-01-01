import {
  publishedTrackIds,
  publishedPage,
  findPublishedPostBySlug,
  listPublishedPostUrls
} from '../server/db/queries/posts';
import { rideDownload, rideGeometry } from '../server/services/ride';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { getPlatformProxy } from 'wrangler';

import { uploadTrack } from '../server/services/admin/tracks';
import { trackStorage } from '../server/storage/tracks';
import { parseGpx, exportGpx } from '../app/features/track-import/gpx';
import type { R2Bucket, D1Database } from '@cloudflare/workers-types';
import { drizzle } from 'drizzle-orm/d1';

import * as schema from '../server/db/schema';
import { saveArticle, changePublication } from '../server/services/admin/posts';
import { getEditorArticle, listAdminPosts } from '../server/db/queries/adminPosts';

test('Миграция, изоляция черновика и одна предыдущая публикация', async (t) => {
  const proxy = await getPlatformProxy<{ DB: D1Database; TRACKS: R2Bucket }>({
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
  await migrate('0004_media_guards');
  await migrate('0005_ride_tracks');
  await binding
    .prepare("UPDATE post_versions SET track_url='https://mapmagic.app/old' WHERE post_id=1")
    .run();
  await migrate('0006_track_links');
  await migrate('0007_pending_photo_alt');
  assert.equal((await binding.prepare('select count(*) as n from photo_variants').first())?.n, 1);
  await assert.rejects(
    binding.prepare("UPDATE photos SET alt='' WHERE id='p_test'").run(),
    /published photo requires alt/
  );
  const read = async () => (await getEditorArticle(db, 1)).article;
  const publicIds = () => publishedTrackIds(db, 'rides', 'test');
  const publicPost = () => findPublishedPostBySlug(db, 'rides', 'test');
  const act = async (action: string) => changePublication(db, { ...(await read()), action });
  const first = await read();
  await binding.batch([
    binding.prepare(
      "INSERT INTO photos(id,alt,width,height,thumbhash) VALUES ('p_pending','',100,100,'test')"
    ),
    binding.prepare(
      "INSERT INTO photo_variants(photo_id,storage_key,width,height,size_bytes) VALUES ('p_pending','pending.webp',100,100,100)"
    )
  ]);
  const pendingBody = {
    ...first.body,
    content: [...first.body.content, { type: 'photo', attrs: { photoId: 'p_pending' } }]
  };
  for (const patch of [{ body: pendingBody }, { coverPhotoId: 'p_pending' }]) {
    await assert.rejects(saveArticle(db, { ...first, ...patch, publish: true }), {
      statusCode: 422,
      message: /описания фотографий/
    });
  }
  await assert.rejects(
    binding
      .prepare(
        "insert into post_photo_usages select 'p_pending',id from post_versions where slot='current'"
      )
      .run(),
    /missing photo alt/
  );
  assert.deepEqual(first.trackLinks, [{ url: 'https://mapmagic.app/old', label: '' }]);
  await assert.rejects(
    saveArticle(db, {
      ...first,
      publish: true,
      trackLinks: [{ label: 'Bad', url: 'javascript:void(0)' }]
    }),
    { statusCode: 422 }
  );
  const trackLinks = [
    { label: 'Garmin', url: 'https://connect.garmin.com/ride' },
    ...first.trackLinks
  ];
  assert.deepEqual(first.trackIds, []);
  const storage = trackStorage(proxy.env.TRACKS);

  async function upload(n: number) {
    const gpx = exportGpx([
      [
        [50, 20, null, null],
        [50, 20 + n, null, null]
      ]
    ]);
    const file = new File([gpx], n + '.gpx');
    const form = new FormData();
    form.set('source', file);
    form.set('gpx', file);
    form.set('data', JSON.stringify(parseGpx(gpx).data));
    const track = await uploadTrack(db, storage, form);
    assert.equal(await (await storage.getGpx(track.id))?.text(), gpx);
    assert.equal(await (await proxy.env.TRACKS.get(track.id + '/original'))?.text(), gpx);
    return track.id;
  }

  const trackIds = [await upload(2), await upload(1)];
  const trackOverrides = { distance: 25, minAltitude: -2 };
  for (const ids of [[crypto.randomUUID()], [...trackIds, ...trackIds]])
    await assert.rejects(saveArticle(db, { ...first, trackIds: ids, publish: false }), {
      statusCode: 422
    });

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
  const options = { category: 'rides', page: 1, sort: 'updated', q: '', status: 'all' } as const;
  const list = await listAdminPosts(db, options);
  assert.equal(list.items.length, 2);
  assert.equal(list.items.find((p) => p.id === created.id)?.title, 'Без названия');
  assert.equal(list.counts.draft, 1);
  const blogList = await listAdminPosts(db, { ...options, category: 'blog', q: 'ЧЕРНОВИК' });
  assert.deepEqual(
    blogList.items.map((p) => p.id),
    [2]
  );
  assert.equal(list.pagination.total + blogList.pagination.total, 3);
  assert.equal((await publishedPage(db, 'rides', 1)).items.length, 1);
  assert.equal((await publishedPage(db, 'blog', 1)).pagination.total, 0);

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
  const heading = {
    type: 'heading',
    attrs: { level: 3 },
    content: [{ type: 'text', text: 'Третий уровень' }]
  };
  const body = { ...first.body, content: [...first.body.content, heading, links] };
  await saveArticle(db, {
    ...first,
    body,
    trackIds,
    trackLinks,
    trackOverrides,
    title: 'Вторая',
    publish: false
  });
  assert.deepEqual((await read()).body.content.at(-1), links);
  assert.deepEqual(
    (await getEditorArticle(db, 1)).tracks.map((t) => t.name),
    ['2.gpx', '1.gpx']
  );
  assert.deepEqual((await read()).trackOverrides, trackOverrides);
  assert.deepEqual(await publicIds(), []);
  assert.equal((await publicPost())?.stats, undefined);
  assert.ok(!JSON.stringify(await publicPost()).includes(trackIds[0] ?? ''));
  await assert.rejects(saveArticle(db, { ...first, publish: true }), { statusCode: 409 });
  assert.equal((await publicPost())?.title, 'Первая');
  await act('unpublish');
  assert.equal(await publicPost(), undefined);
  assert.deepEqual(await listPublishedPostUrls(db), []);
  await binding.prepare("UPDATE photos SET alt='' WHERE id='p_test'").run();
  await assert.rejects(act('republish'), { statusCode: 422 });
  assert.equal(await publicPost(), undefined);
  await binding.prepare("UPDATE photos SET alt='Снимок' WHERE id='p_test'").run();
  await act('republish');
  assert.equal((await publicPost())?.title, 'Первая');
  assert.equal((await read()).title, 'Вторая');
  await assert.rejects(saveArticle(db, { ...(await read()), slug: 'new', publish: true }), {
    statusCode: 409
  });
  await saveArticle(db, { ...(await read()), publish: true });
  assert.deepEqual((await publicPost())?.body.content.slice(-2), [heading, links]);
  assert.deepEqual(await publicIds(), trackIds);
  const post = await publicPost();
  assert.deepEqual(post?.trackLinks, trackLinks);
  assert.equal(post?.stats?.distance, 25);
  assert.equal(post?.stats?.minAltitude, -2);
  assert.ok(!JSON.stringify(post).includes(trackIds[0] ?? ''));
  const line = await rideGeometry(storage, trackIds);
  assert.deepEqual(line, [
    [
      [50, 20],
      [50, 22]
    ],
    [
      [50, 20],
      [50, 21]
    ]
  ]);
  await proxy.env.TRACKS.delete(trackIds[0] + '/line.json');
  assert.deepEqual(await rideGeometry(storage, trackIds), line);
  const stream = await rideDownload(storage, trackIds);
  const output = await new Response(stream as ReadableStream<Uint8Array>).text();
  assert.deepEqual(
    parseGpx(output).segments.map((s) => s.map((p) => p.slice(0, 2))),
    line
  );
  await act('unpublish');
  assert.deepEqual(await publicIds(), []);
  await act('republish');
  assert.deepEqual(await publicIds(), trackIds);
  await saveArticle(db, {
    ...(await read()),
    title: 'Третья',
    trackIds: [],
    trackLinks: [],
    trackOverrides: {},
    publish: true
  });
  await act('restore');
  assert.deepEqual((await read()).trackLinks, trackLinks);
  assert.deepEqual(await publicIds(), []);
  assert.deepEqual((await read()).trackIds, trackIds);
  assert.deepEqual((await read()).trackOverrides, trackOverrides);
  assert.equal((await read()).title, 'Вторая');
  assert.equal((await publicPost())?.title, 'Третья');
  await assert.rejects(act('restore'), { statusCode: 409 });
  assert.equal((await db.select().from(schema.postPhotoUsages)).length, 3);
  await act('discard');
  assert.deepEqual((await read()).trackIds, []);
  assert.equal((await read()).title, 'Третья');
  assert.equal((await db.select().from(schema.postPhotoUsages)).length, 2);
  // Одинаковый slug в двух разделах не должен открывать чужой трек или черновик.
  const blog = {
    ...first,
    ...empty,
    category: 'blog',
    slug: 'test',
    title: 'В блоге',
    description: first.description,
    coverPhotoId: first.coverPhotoId,
    body: first.body,
    trackIds,
    trackOverrides,
    trackLinks
  };
  await saveArticle(db, { ...blog, publish: false });
  const blogIds = () => publishedTrackIds(db, 'blog', 'test');
  assert.deepEqual(await blogIds(), []);
  const readBlog = async () => (await getEditorArticle(db, created.id)).article;
  await saveArticle(db, { ...(await readBlog()), publish: true });
  assert.deepEqual(await blogIds(), trackIds);
  assert.deepEqual(await publicIds(), []);
  const publishedBlog = await findPublishedPostBySlug(db, 'blog', 'test');
  assert.equal(publishedBlog?.stats?.distance, 25);
  assert.deepEqual(publishedBlog?.trackLinks, trackLinks);
  await saveArticle(db, {
    ...(await readBlog()),
    trackIds: [],
    trackOverrides: {},
    publish: false
  });
  assert.deepEqual(await blogIds(), trackIds);
  assert.deepEqual((await binding.prepare('PRAGMA foreign_key_check').all()).results, []);
});
