import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getSchema, Node } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { EditorState, TextSelection } from '@tiptap/pm/state';

import { insertPhoto, addsDuplicate } from '../app/features/editor/photoInsertion';

const schema = getSchema([
  StarterKit,
  Node.create({
    name: 'photo',
    group: 'block',
    atom: true,
    addAttributes: () => ({ photoId: { default: null }, caption: { default: '' } })
  })
]);

const paragraph = (text = '') => schema.node('paragraph', null, text ? [schema.text(text)] : []);

test('Пустой абзац заменяется фото, курсор готов к продолжению текста', () => {
  const state = EditorState.create({ schema });
  const change = insertPhoto(state, 'p_a');
  assert.ok(change);
  change.doc.check();
  assert.equal(change.doc.childCount, 2);
  assert.equal(change.doc.firstChild?.attrs.photoId, 'p_a');
  assert.equal(change.selection.$from.parent.type.name, 'paragraph');
  const next = state.apply(change);
  assert.equal(insertPhoto(next, 'p_a'), undefined);
  const again = insertPhoto(next, 'p_b');
  assert.ok(again);
  assert.equal(again.doc.childCount, 3);
  assert.equal(again.doc.child(1).attrs.photoId, 'p_b');
});

test('Вставка сохраняет выделение как текст, перенос учитывает координаты вместо выделения', () => {
  const doc = schema.node('doc', null, [paragraph('Раз'), paragraph('Два')]);
  const state = EditorState.create({ doc, selection: TextSelection.create(doc, 1, 4) });
  for (const pos of [undefined, 0, 2, 5, doc.content.size]) {
    const tr = insertPhoto(state, 'p_a', pos);
    assert.ok(tr);
    tr.doc.check();
    assert.equal(tr.doc.textContent, 'РазДва');
    assert.equal(tr.selection.$from.parent.type.name, 'paragraph');
    assert.equal(tr.selection.$from.parentOffset, 0);
    if (pos === 0) assert.equal(tr.doc.firstChild?.attrs.photoId, 'p_a');
    if (pos === 5 || pos === undefined) assert.equal(tr.doc.child(1).attrs.photoId, 'p_a');
  }
});

test('Копирование не дублирует фото, перемещение и старые повторы допустимы', () => {
  const photo = schema.node('photo', { photoId: 'p_a' });
  const before = schema.node('doc', null, [photo, paragraph()]);
  const after = schema.node('doc', null, [paragraph(), photo]);
  const duplicate = schema.node('doc', null, [photo, paragraph(), photo]);
  assert.ok(addsDuplicate(before, duplicate));
  assert.ok(!addsDuplicate(before, after));
  assert.ok(!addsDuplicate(duplicate, duplicate));
});
