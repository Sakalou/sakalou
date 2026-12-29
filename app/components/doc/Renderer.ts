import type { PhotoMap } from '#shared/types/photo';
import type { VNodeChild } from 'vue';

import { DocPhoto, DocYoutube, NuxtLink } from '#components';
import type { Doc, DocNode, Mark } from '#shared/content/doc';

/**
 * Рисует тело поста (ProseMirror JSON) своими компонентами, без `generateHTML`.
 * Неизвестные узлы пропускаются с предупреждением в консоли.
 */
export default defineComponent({
  name: 'DocRenderer',
  props: {
    photos: { type: Object as PropType<PhotoMap>, required: true },
    doc: { type: Object as PropType<Doc>, required: true },
    category: { type: String as PropType<Category>, required: true },
    slug: { type: String, required: true }
  },
  setup(props) {
    const MARK_TAGS = { bold: 'strong', italic: 'em', strike: 'del', code: 'code' } as const;

    function wrap(child: VNodeChild, mark: Mark): VNodeChild {
      if (mark.type === 'link') {
        const { href, target } = mark.attrs;
        const attrs = target === '_blank' ? { target, rel: 'noopener' } : {};
        return h(NuxtLink, { to: href, ...attrs }, () => child);
      }

      return h(MARK_TAGS[mark.type], [child]);
    }

    return () => {
      let firstPhoto = true;

      const children = (nodes: DocNode[] = []): VNodeChild[] => nodes.map(render);

      function render(node: DocNode): VNodeChild {
        switch (node.type) {
          case 'text':
            return (node.marks ?? []).reduce<VNodeChild>(
              (child, mark) => wrap(child, mark),
              node.text
            );
          case 'paragraph':
            return h('p', children(node.content));
          case 'heading':
            return h(`h${node.attrs?.level ?? 2}`, children(node.content));
          case 'bulletList':
            return h('ul', children(node.content));
          case 'orderedList':
            return h('ol', { start: node.attrs?.start }, children(node.content));
          case 'listItem':
            return h('li', children(node.content));
          case 'blockquote':
            return h('blockquote', children(node.content));
          case 'horizontalRule':
            return h('hr');
          case 'hardBreak':
            return h('br');
          case 'photo': {
            const { attrs } = node;
            const source =
              'photoId' in attrs
                ? props.photos[attrs.photoId]
                : { ...attrs, category: props.category, slug: props.slug };
            if (!source)
              return h('p', { class: 'text-center' }, attrs.caption || 'Фотография недоступна');
            const eager = firstPhoto;
            firstPhoto = false;
            return h(DocPhoto, { source, caption: attrs.caption, eager });
          }
          case 'youtube':
            return h(DocYoutube, node.attrs);
          default:
            console.warn('DocRenderer: неизвестный узел', (node as { type: string }).type);

            return null;
        }
      }

      return h('div', { class: 'contents' }, children(props.doc.content));
    };
  }
});
