import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parsePage, pagination, pageNumbers } from '../shared/utils/pagination';
import { matchingPostIds } from '../server/utils/postSearch';

test('Номер страницы по умолчанию и некорректные значения URL', () => {
  assert.equal(parsePage(undefined), 1);
  assert.equal(parsePage('12'), 12);
  for (const invalid of [null, '', '0', '-1', '01', '1.1', '1e2', ['1', '2'], '9007199254740991'])
    assert.equal(parsePage(invalid), null);
});

test('Пустой раздел и границы последней страницы', () => {
  assert.equal(pagination(1, 12, 0).totalPages, 1);
  assert.equal(pagination(2, 12, 24).totalPages, 2);
  assert.equal(pagination(2, 24, 25).totalPages, 2);
});

test('Навигация сохраняет первую, текущую и последнюю страницы без повторов', () => {
  assert.deepEqual(pageNumbers(2, 4), [1, 2, 3, 4]);
  assert.deepEqual(pageNumbers(7, 24), [1, null, 6, 7, 8, null, 24]);
  for (let page = 1; page <= 24; page++) {
    const numbers = pageNumbers(page, 24).filter((n) => n !== null);
    assert.equal(numbers[0], 1);
    assert.equal(numbers.at(-1), 24);
    assert.ok(numbers.includes(page));
    assert.deepEqual(
      numbers,
      [...new Set(numbers)].sort((a, b) => a - b)
    );
  }
});

test('Поиск по названию и адресу учитывает кириллицу, длинные запросы и буквальные символы', () => {
  const posts = [
    { id: 1, title: 'Велоотчёт о поездке в Полесье', slug: 'polesye-spring' },
    { id: 2, title: 'Сакалоў [*]', slug: 'test-ride' },
    { id: 3, title: '', slug: 'draft-1' }
  ];
  assert.deepEqual(matchingPostIds(posts, 'ОТЧЁТ О ПОЕЗДКЕ В ПОЛЕСЬЕ'), [1]);
  assert.deepEqual(matchingPostIds(posts, 'POLESYE-SPRING'), [1]);
  assert.deepEqual(matchingPostIds(posts, ' лоў '), [2]);
  assert.deepEqual(matchingPostIds(posts, '*'), [2]);
  assert.deepEqual(matchingPostIds(posts, '?'), []);
  assert.deepEqual(matchingPostIds(posts, 'без названия'), [3]);
});
