import type { InjectionKey } from 'vue';
import type { DocNode } from '#shared/content/doc';
import type { Coordinate } from '#shared/ride';
import { slide, type Slide } from '~/entities/photo/gallery';

export interface MapPhoto extends Slide {
  key: string;
  position: Coordinate;
}
export const locatePhoto: InjectionKey<(key: string) => void> = Symbol('locatePhoto');

export function mapPhotos(post: Post) {
  const result: MapPhoto[] = [];
  function visit(nodes: DocNode[]) {
    for (const node of nodes) {
      if (node.type === 'photo') {
        const a = node.attrs;
        if ('photoId' in a) {
          const photo = post.photos[a.photoId];
          if (photo?.location)
            result.push({
              key: photo.id,
              position: [photo.location.lat, photo.location.lng],
              ...slide(photo, a.caption)
            });
        } else if (a.latlng) {
          result.push({
            key: a.file,
            position: a.latlng,
            ...slide({ ...a, category: post.category, slug: post.slug }, a.caption)
          });
        }
      } else if ('content' in node && node.content) visit(node.content);
    }
  }
  visit(post.body.content);
  return result;
}
