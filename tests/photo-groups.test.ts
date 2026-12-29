import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupPhotos } from '../app/widgets/ride/groups';

test('Маркеры объединяются через границу ячеек и разделяются при приближении', () => {
  const points = [31, 33, 90, 31, 60].map((x) => ({ x, y: 0 }));
  assert.deepEqual(groupPhotos(points), [[0, 1, 3, 4], [2]]);
  assert.deepEqual(groupPhotos(points.map(({ x }) => ({ x: x * 32, y: 0 }))), [
    [0, 3],
    [1],
    [2],
    [4]
  ]);
  assert.deepEqual(groupPhotos([]), []);
});
