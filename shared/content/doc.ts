/**
 * Формат тела поста: ProseMirror JSON, совместимый с Tiptap.
 * Стандартные узлы (paragraph, heading, списки…) — как в Tiptap StarterKit,
 * кастомные `photo` и `youtube` описаны ниже.
 */

export type Mark =
  { type: 'bold' | 'italic' | 'strike' | 'code' } | { type: 'link'; attrs: { href: string } };

export interface TextNode {
  type: 'text';
  text: string;
  marks?: Mark[];
}

export interface PhotoNode {
  type: 'photo';
  attrs: {
    /** Имя файла внутри `{category}/{slug}/` на ImageKit; позже заменится на `photoId`. */
    file: string;
    alt: string;
    ratio: [number, number];
    latlng?: [number, number];
    caption?: string;
  };
}

export interface YoutubeNode {
  type: 'youtube';
  attrs: { id: string; title: string; horizontal: boolean };
}

export interface ElementNode {
  type:
    | 'paragraph'
    | 'heading'
    | 'bulletList'
    | 'orderedList'
    | 'listItem'
    | 'blockquote'
    | 'horizontalRule'
    | 'hardBreak';
  attrs?: Record<string, number>;
  content?: DocNode[];
}

export type DocNode = TextNode | PhotoNode | YoutubeNode | ElementNode;

export interface Doc {
  type: 'doc';
  content: DocNode[];
}
