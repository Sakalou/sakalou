import type { Corrections } from './tracks';
import { isTrackUrl, type TrackLink } from '../trackLinks';
import type { Doc } from '../content/doc';

export interface ArticleForm {
  id?: number;
  editorRevision?: string;
  category: Category;
  slug: string;
  title: string;
  date: string;
  description: string;
  seoTitle: string;
  seoDescription: string;
  socialTitle: string;
  socialDescription: string;
  coverPhotoId: string | null;
  showPhotoLocations: boolean;
  trackLinks: TrackLink[];
  trackIds: string[];
  trackOverrides: Corrections;
  body: Doc;
}

export function photoIds(doc: Doc) {
  const ids = new Set<string>();

  function walk(nodes: Doc['content']) {
    for (const n of nodes) {
      if (n.type === 'photo' && 'photoId' in n.attrs) ids.add(n.attrs.photoId);
      if ('content' in n && n.content) walk(n.content);
    }
  }

  walk(doc.content);
  return [...ids];
}

function hasText(nodes: Doc['content']): boolean {
  return nodes.some((node) =>
    node.type === 'text'
      ? !!node.text.trim()
      : 'content' in node && !!node.content && hasText(node.content)
  );
}

export function publicationError(form: ArticleForm) {
  if (!form.title.trim()) return 'Введите заголовок.';
  if (!form.slug.match(/^[a-z0-9]+(?:-[a-z0-9]+)*$/))
    return 'Укажите адрес латиницей, цифрами и дефисами.';
  if (!form.description.trim()) return 'Добавьте краткое описание для карточки.';
  if (!form.coverPhotoId) return 'Выберите обложку в медиатеке.';
  if (
    ![form.seoTitle, form.seoDescription, form.socialTitle, form.socialDescription].every((s) =>
      s.trim()
    )
  )
    return 'Заполните заголовки и описания для поиска и соцсетей.';
  if (form.trackLinks.some((link) => !isTrackUrl(link.url)))
    return 'Проверьте адреса ссылок на трек.';
  if (!hasText(form.body.content)) return 'Добавьте текст статьи.';
}
