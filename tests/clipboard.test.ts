import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getSchema } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { AllSelection, EditorState, TextSelection } from '@tiptap/pm/state';

import { pasteText } from '../app/features/editor/clipboard';

const schema = getSchema([StarterKit]);

const doc = schema.node('doc', null, [
  schema.node('paragraph', null, [schema.text('Маршрут', [schema.mark('bold')])])
]);

const url = 'https://example.org/route';

test('Обычная вставка адреса сохраняет выделенные слова и их начертание', () => {
  for (const selection of [TextSelection.create(doc, 1, 8), new AllSelection(doc)]) {
    const state = EditorState.create({ doc, selection });
    const result = pasteText(state, url, false)?.doc;
    assert.equal(result?.textContent, 'Маршрут');
    const marks = result?.firstChild?.firstChild?.marks ?? [];
    assert.ok(marks.some((m) => m.type.name === 'bold'));
    assert.ok(
      marks.some(
        (m) => m.type.name === 'link' && m.attrs.href === url && m.attrs.target === '_blank'
      )
    );
    assert.equal(pasteText(state, 'Другая строка', false), undefined);
  }
});

test('Вставка без оформления заменяет выделение, сохраняя пустые строки и буквальный текст', () => {
  const state = EditorState.create({ doc, selection: new AllSelection(doc) });
  const result = pasteText(state, '**Текст**\r\n\r\n' + url, true)?.doc;
  assert.ok(result);
  assert.equal(result.childCount, 3);
  assert.equal(result.child(0).textContent, '**Текст**');
  assert.equal(result.child(1).textContent, '');
  assert.equal(result.child(2).textContent, url);
  result.descendants((node) => assert.equal(node.marks.length, 0));
});
