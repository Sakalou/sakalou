import { TextSelection, type EditorState } from '@tiptap/pm/state';
import type { Node } from '@tiptap/pm/model';

function counts(doc: Node) {
  const result = new Map<string, number>();
  doc.descendants((node) => {
    if (node.type.name === 'photo') {
      const id = node.attrs.photoId;
      result.set(id, (result.get(id) ?? 0) + 1);
    }
    return !node.isTextblock;
  });
  return result;
}

// Не блокируем редактирование старых документов с уже существующими повторами.
export function addsDuplicate(before: Node, after: Node) {
  const next = counts(after);
  let previous: Map<string, number> | undefined;
  for (const [id, count] of next) {
    if (count < 2) continue;
    previous ??= counts(before);
    if (count > (previous.get(id) ?? 0)) return true;
  }
  return false;
}

export function insertPhoto(state: EditorState, photoId: string, position = state.selection.to) {
  const { doc, schema, tr } = state;
  if (counts(doc).has(photoId)) return;
  const photo = schema.node('photo', { photoId, caption: '' });
  const point = doc.resolve(position);
  // Сохраняем выделенный текст. Пустой абзац заменяем фотографией.
  if (point.parent.isTextblock && !point.parent.content.size) {
    tr.replaceWith(point.before(), point.after(), photo);
  } else tr.insert(position, photo);
  let end = 0;
  tr.doc.descendants((node, pos) => {
    if (node.type.name === 'photo' && node.attrs.photoId === photoId) end = pos + node.nodeSize;
  });
  if (!end) return;
  if (tr.doc.resolve(end).nodeAfter?.type.name !== 'paragraph')
    tr.insert(end, schema.node('paragraph'));
  return tr.setSelection(TextSelection.create(tr.doc, end + 1)).scrollIntoView();
}
