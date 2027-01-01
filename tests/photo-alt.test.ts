import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  applyPhotoAlt,
  broadcastPhotoAlt,
  listenPhotoAlt,
  type PhotoAlt
} from '../app/features/media/photoAlt';

test(
  'Вкладка получает только описание и ревизию, без замены снимка',
  { timeout: 3000 },
  async (t) => {
    const photo = { id: 'p_1', alt: '', revision: 1 };
    const items = [photo];
    const received = new Promise<PhotoAlt>((resolve) => {
      const stop = listenPhotoAlt(resolve);
      assert.ok(stop);
      t.after(stop);
    });
    const update = { id: 'p_1', alt: 'Перевал', revision: 2 };
    const source = { ...update, visible: true, variants: [] };
    broadcastPhotoAlt(source);
    const message = await received;
    assert.deepEqual(message, update);
    applyPhotoAlt(photo, message);
    assert.equal(items[0], photo);
    assert.deepEqual(items[0], update);
    applyPhotoAlt(photo, { ...update, id: 'p_2', alt: 'Другой кадр', revision: 3 });
    applyPhotoAlt(photo, { ...update, alt: 'Старое описание', revision: 1 });
    assert.deepEqual(photo, update);
    applyPhotoAlt(photo, { ...update, alt: '', revision: 3 });
    assert.equal(photo.alt, '');
  }
);
