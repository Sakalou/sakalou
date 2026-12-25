import { Fragment, Slice } from '@tiptap/pm/model';
import type { EditorProps } from '@tiptap/pm/view';
import { AllSelection, TextSelection, type EditorState } from '@tiptap/pm/state';
import { isArticleLink } from '../../../shared/content/link';

// Разметку из других приложений разбираем в неактивном шаблоне.
// Шрифты и цвета отбрасывает схема Tiptap, начертания он читает и из style.
export function cleanClipboardHtml(html: string) {
  const template = document.createElement('template');
  template.innerHTML = html;
  const root = template.content;
  root
    .querySelectorAll('script,style,meta,link,iframe,object,embed,img,svg,video,audio,[hidden]')
    .forEach((node) => node.remove());
  for (const heading of root.querySelectorAll('h1,h3,h4,h5,h6')) {
    const h2 = template.ownerDocument.createElement('h2');
    h2.append(...heading.childNodes);
    heading.replaceWith(h2);
  }
  // Не даём обычным HTML-атрибутам перекрыть проверенные данные медиаблоков.
  for (const node of root.querySelectorAll('figure[data-photo-id],div[data-youtube-id]')) {
    for (const name of ['id', 'title', 'horizontal', 'photoid', 'caption'])
      node.removeAttribute(name);
  }
  for (const list of root.querySelectorAll('ol')) {
    if (!/^\d+$/.test(list.getAttribute('start') ?? '') || list.start < 1)
      list.removeAttribute('start');
    list.removeAttribute('type');
  }
  const internal = !!root.querySelector('[data-pm-slice]');
  for (const link of root.querySelectorAll('a')) {
    const href = link.getAttribute('href')?.trim();
    if (!href || !isArticleLink(href)) {
      link.replaceWith(...link.childNodes);
      continue;
    }
    link.setAttribute('href', href);
    link.removeAttribute('class');
    link.removeAttribute('title');
    link.setAttribute('rel', 'noopener');
    const currentTab = link.target === '_self' || (internal && !link.target);
    link.target = currentTab ? '_self' : '_blank';
  }
  return template.innerHTML;
}

export function pasteText(state: EditorState, text: string, plain: boolean) {
  const { selection, schema, doc } = state;
  if (plain && text) {
    const paragraphs = text
      .split(/\r\n?|\n/)
      .map((line) => schema.node('paragraph', null, line ? schema.text(line) : undefined));
    // Не запускаем автоматическое распознавание ссылок и Markdown.
    return state.tr
      .replaceSelection(new Slice(Fragment.fromArray(paragraphs), 1, 1))
      .scrollIntoView();
  }

  const href = text.trim();
  if (!isArticleLink(href)) return;
  const range =
    selection instanceof AllSelection && doc.childCount === 1 && doc.firstChild?.isTextblock
      ? TextSelection.create(doc, 1, doc.content.size - 1)
      : selection;
  if (
    !(range instanceof TextSelection) ||
    range.empty ||
    !range.$from.sameParent(range.$to) ||
    doc.rangeHasMark(range.from, range.to, schema.marks.code!)
  )
    return;
  return state.tr.addMark(range.from, range.to, schema.mark('link', { href, target: '_blank' }));
}

export function clipboardProps(): EditorProps {
  // ProseMirror сообщает о вставке без оформления до вызова handlePaste.
  let plain = false;
  return {
    transformPastedHTML: cleanClipboardHtml,
    transformPasted(slice, _view, plainText) {
      plain = plainText;
      return slice;
    },
    handlePaste(view, event, slice) {
      const text = event.clipboardData?.getData('text/plain') ?? '';
      const transaction = pasteText(view.state, text, plain);
      if (transaction) {
        view.dispatch(transaction);
        return true;
      }
      // Картинка из браузера не должна стирать выделенный текст.
      return !slice.size && !!event.clipboardData?.types.includes('text/html');
    }
  };
}
