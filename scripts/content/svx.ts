import type { ListItem, PhrasingContent, Root, RootContent } from 'mdast';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { parse as parseYaml } from 'yaml';

import type { Doc, DocNode, ElementNode, Mark, TextNode } from '../../shared/content/doc.ts';

export interface Frontmatter {
  title: string;
  date: string;
  description: string;
  image: string;
  track?: string;
}

export interface ConvertedPost {
  meta: Frontmatter;
  doc: Doc;
  /** Нестрашные странности исходника, которые конвертер исправил. */
  warnings: string[];
}

let warnings: string[] = [];

const processor = unified().use(remarkParse).use(remarkGfm);

export function convertSvx(source: string, name: string): ConvertedPost {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) throw new Error(`${name}: нет frontmatter`);

  warnings = [];

  const meta = parseFrontmatter(parseYaml(match[1]!), name);
  const tree = processor.parse(match[2]!) as Root;
  const content = blocks(tree.children, name);

  return { meta, doc: { type: 'doc', content }, warnings };
}

function parseFrontmatter(raw: Record<string, unknown>, name: string): Frontmatter {
  const date = raw.date instanceof Date ? raw.date.toISOString().slice(0, 10) : String(raw.date);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`${name}: неверная date "${date}"`);

  for (const key of ['title', 'description', 'image'] as const) {
    if (typeof raw[key] !== 'string' || !raw[key]) throw new Error(`${name}: нет поля ${key}`);
  }

  return {
    title: raw.title as string,
    date,
    description: raw.description as string,
    image: raw.image as string,
    ...(typeof raw.track === 'string' && raw.track ? { track: raw.track } : {})
  };
}

// --- блоки ---

function blocks(nodes: RootContent[], name: string): DocNode[] {
  return nodes.flatMap((node) => block(node, name));
}

function block(node: RootContent, name: string): DocNode[] {
  switch (node.type) {
    case 'paragraph':
      return [element('paragraph', inline(node.children, [], name))];
    case 'heading':
      return [
        { ...element('heading', inline(node.children, [], name)), attrs: { level: node.depth } }
      ];
    case 'list': {
      const items = node.children.map((item: ListItem) =>
        element('listItem', blocks(item.children, name))
      );

      return node.ordered
        ? [{ type: 'orderedList', attrs: { start: node.start ?? 1 }, content: items }]
        : [{ type: 'bulletList', content: items }];
    }
    case 'blockquote':
      return [element('blockquote', blocks(node.children, name))];
    case 'thematicBreak':
      return [{ type: 'horizontalRule' }];
    case 'html':
      return components(node.value, name);
    default:
      throw new Error(`${name}: неподдерживаемый блок "${node.type}"`);
  }
}

function element(
  type: 'paragraph' | 'heading' | 'listItem' | 'blockquote',
  content: DocNode[]
): ElementNode {
  return content.length ? { type, content } : { type };
}

// --- Svelte-компоненты <Image/> и <Youtube/> ---

const TAG = /<(Image|Youtube)\s((?:"[^"]*"|\{[^}]*\}|[^>"{])*?)\s*\/>/g;
const ATTR = /([A-Za-z]+)(?:=(?:"([^"]*)"|\{([^}]*)\}))?/g;

function components(html: string, name: string): DocNode[] {
  const rest = html.replace(/<script[\s\S]*?<\/script>/g, '');
  const nodes: DocNode[] = [];

  const leftover = rest.replace(TAG, (_, tag: string, attrs: string) => {
    nodes.push(tag === 'Image' ? photo(attributes(attrs), name) : youtube(attributes(attrs), name));

    return '';
  });

  if (leftover.trim())
    throw new Error(`${name}: неизвестный HTML "${leftover.trim().slice(0, 80)}"`);

  return nodes;
}

type Attributes = Record<string, string | (number | null)[] | true>;

function attributes(source: string): Attributes {
  const result: Attributes = {};

  for (const [, key, str, expr] of source.matchAll(ATTR)) {
    result[key!] = str !== undefined ? str : expr !== undefined ? JSON.parse(expr) : true;
  }

  return result;
}

function text(attrs: Attributes, key: string, name: string): string {
  const value = attrs[key];

  if (typeof value !== 'string' || !value) throw new Error(`${name}: нет атрибута ${key}`);
  if (/[&\\]/.test(value)) throw new Error(`${name}: спецсимволы в атрибуте ${key}: ${value}`);

  return value;
}

function pair(attrs: Attributes, key: string, name: string): [number, number] | undefined {
  const value = attrs[key];

  if (value === undefined) return undefined;
  if (Array.isArray(value) && value.length === 1 && value[0] === null) {
    warnings.push(`${name}: пустой ${key}={[null]} пропущен`);

    return undefined;
  }
  if (!Array.isArray(value) || value.length !== 2 || value.some((n) => typeof n !== 'number')) {
    throw new Error(`${name}: неверный атрибут ${key}`);
  }

  return [value[0]!, value[1]!];
}

function photo(attrs: Attributes, name: string): DocNode {
  const ratio = pair(attrs, 'ratio', name);

  if (!ratio) throw new Error(`${name}: у Image нет ratio`);

  const latlng = pair(attrs, 'latlng', name);

  return {
    type: 'photo',
    attrs: {
      file: text(attrs, 'file', name),
      alt: text(attrs, 'alt', name),
      ratio,
      ...(latlng && { latlng }),
      ...(attrs.title !== undefined && { caption: text(attrs, 'title', name) })
    }
  };
}

function youtube(attrs: Attributes, name: string): DocNode {
  return {
    type: 'youtube',
    attrs: {
      id: text(attrs, 'id', name),
      title: text(attrs, 'title', name),
      horizontal: attrs.horizontal === true
    }
  };
}

// --- строчные узлы ---

function inline(nodes: PhrasingContent[], marks: Mark[], name: string): DocNode[] {
  const result = nodes.flatMap((node): DocNode[] => {
    switch (node.type) {
      case 'text':
        if (/<(?:Image|Youtube)\b/.test(node.value)) {
          throw new Error(
            `${name}: компонент попал в текст. Проверьте пустые строки вокруг него и уберите пробелы внутри ratio и latlng.`
          );
        }
        return plainText(node.value, marks);
      case 'delete':
        return inline(node.children, [...marks, { type: 'strike' }], name);
      case 'emphasis':
        return inline(node.children, [...marks, { type: 'italic' }], name);
      case 'strong':
        return inline(node.children, [...marks, { type: 'bold' }], name);
      case 'inlineCode':
        return textNode(node.value, [...marks, { type: 'code' }]);
      case 'link':
        return inline(node.children, [...marks, { type: 'link', attrs: { href: node.url } }], name);
      case 'break':
        return [{ type: 'hardBreak' }];
      default:
        throw new Error(`${name}: неподдерживаемый inline "${node.type}"`);
    }
  });

  return mergeText(result);
}

/**
 * Старый mdsvex понимал `Барано__вичи__` (подчёркивания внутри слова) как жирный текст,
 * CommonMark — нет. Сохраняем прежний вид.
 */
function plainText(value: string, marks: Mark[]): DocNode[] {
  const text = value.replace(/\s*\n\s*/g, ' ');

  return text
    .split(/__([^_]+)__/)
    .flatMap((part, index) =>
      index % 2
        ? textNode(typography(part), [...marks, { type: 'bold' }])
        : textNode(typography(part), marks)
    );
}

function textNode(value: string, marks: Mark[]): DocNode[] {
  return value ? [{ type: 'text', text: value, ...(marks.length && { marks }) }] : [];
}

/** Склеивает соседние текстовые узлы с одинаковыми marks. */
function mergeText(nodes: DocNode[]): DocNode[] {
  return nodes.reduce<DocNode[]>((merged, node) => {
    const prev = merged.at(-1);

    if (
      prev?.type === 'text' &&
      node.type === 'text' &&
      JSON.stringify(prev.marks) === JSON.stringify(node.marks)
    ) {
      merged[merged.length - 1] = { ...prev, text: prev.text + node.text } satisfies TextNode;
    } else {
      merged.push(node);
    }

    return merged;
  }, []);
}

/** То, что раньше делал smartypants в mdsvex: «...» → «…», прямые кавычки → “ ”. */
function typography(value: string): string {
  return value
    .replace(/\.\.\./g, '…')
    .replace(/(^|[\s(«[])"/g, '$1“')
    .replace(/"/g, '”');
}
