import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isArticleLink } from '../shared/content/link';

test('В статье разрешены HTTP(S) и пути к статьям', () => {
  for (const href of [
    '/blog/hello',
    '/rides/day-1',
    'https://пример.рф/путь?q=1#test',
    'http://example.org'
  ]) {
    assert.ok(isArticleLink(href), href);
  }
});

test('Адреса с неподдерживаемой схемой, неверным путём и ошибками отклоняются', () => {
  for (const href of [
    'javascript:alert(1)',
    '//example.org',
    '/admin/new',
    '/blog/',
    'https://',
    'https:///example.org',
    'https://example.org/a b',
    'https://example.org/' + 'x'.repeat(2048)
  ]) {
    assert.equal(isArticleLink(href), false, href);
  }
});
