import type { Metric } from '../admin/tracks';
import type { PublicPhoto, PhotoMap } from './photo';
import type { Doc } from '../content/doc';

/** Пост для лент и карточек: без тела. */
export interface PostPreview {
  category: Category;
  slug: string;
  title: string;
  description: string;
  /** `YYYY-MM-DD` */
  date: string;
  /** Имя файла обложки внутри `{category}/{slug}/`. */
  cover: string;
  coverPhotoId: string | null;
  coverPhoto?: PublicPhoto;
}

export interface Post extends PostPreview {
  trackLinks: import('../trackLinks').TrackLink[];
  stats?: Record<Metric, number | null>;
  body: Doc;
  photos: PhotoMap;
}
