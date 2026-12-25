import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseYoutubeLink } from '../shared/content/youtube';

const id = 'ab-CD_12345';

test('Ссылки на видео YouTube сохраняют только идентификатор и формат', () => {
  for (const link of [
    `https://www.youtube.com/watch?list=abc&v=${id}&t=45`,
    ` m.youtube.com/watch?v=${id} `,
    `https://youtu.be/${id}?si=xyz`,
    `https://youtube.com/live/${id}`,
    `https://www.youtube-nocookie.com/embed/${id}`,
    `https://youtube.com/embed/${id}`
  ]) {
    assert.deepEqual(parseYoutubeLink(link), { id, horizontal: true });
  }
  assert.deepEqual(parseYoutubeLink(`https://youtube.com/shorts/${id}/?si=xyz`), {
    id,
    horizontal: false
  });
});

test('Отказ для подменённых адресов, плейлистов и неверных идентификаторов', () => {
  for (const link of [
    '',
    `https://youtube.com.evil.example/watch?v=${id}`,
    `https://youtube.com@evil.example/watch?v=${id}`,
    `https://youtube.com/playlist?list=${id}`,
    `https://youtu.be/${id}/more`,
    'https://youtube.com/watch?v=short',
    'https://youtube.com/shorts/abcdefghij!'
  ])
    assert.equal(parseYoutubeLink(link), undefined);
});
