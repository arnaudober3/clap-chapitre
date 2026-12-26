/**
 * The rich text of an opinion or a résumé: a small Markdown subset, and the two
 * directions between it and the page.
 *
 *     ## Intertitre      - élément de liste      > citation      ---
 *     **gras**           _italique_              [texte](https://…)
 *
 * Markdown rather than HTML because it is what the database holds: nothing stored
 * can carry a script, so nothing has to be sanitised on the way out. The parser
 * returns a tree; `RichText` renders it as React elements and the editor as DOM
 * nodes, and neither ever touches `innerHTML`.
 *
 * A backslash escapes a character that would otherwise be read as formatting.
 * Italic is `_` only: with `*` for both, "***x***" has no single reading.
 */

export type Inline =
  | { type: 'text'; text: string }
  | { type: 'break' }
  | { type: 'strong'; children: Inline[] }
  | { type: 'em'; children: Inline[] }
  | { type: 'link'; href: string; children: Inline[] };

export type Block =
  | { type: 'paragraph' | 'heading' | 'quote'; children: Inline[] }
  | { type: 'list'; items: Inline[][] }
  | { type: 'rule' };

/** http(s), or a path on this site. Everything else — `javascript:` first — is refused. */
export function safeHref(value: string): string | undefined {
  const href = value.trim();
  return /^(https?:\/\/[^\s]+|\/(?![/\\])[^\s]*)$/i.test(href) ? href : undefined;
}

/* -------------------------------------------------------------------------- *
 * Markdown → tree
 * -------------------------------------------------------------------------- */

/** The index of an unescaped `needle` at or after `from`, or -1. */
function find(source: string, needle: string, from: number): number {
  for (let i = from; i < source.length; i += 1) {
    if (source[i] === '\\') i += 1;
    else if (source.startsWith(needle, i)) return i;
  }
  return -1;
}

export function parseInline(source: string): Inline[] {
  const nodes: Inline[] = [];
  const pushText = (text: string) => {
    const last = nodes[nodes.length - 1];
    if (last?.type === 'text') last.text += text;
    else nodes.push({ type: 'text', text });
  };

  let i = 0;
  while (i < source.length) {
    const char = source[i];

    if (char === '\\' && i + 1 < source.length && source[i + 1] !== '\n') {
      pushText(source[i + 1]);
      i += 2;
      continue;
    }
    if (char === '\n') {
      nodes.push({ type: 'break' });
      i += 1;
      continue;
    }
    const mark = source.startsWith('**', i) ? '**' : char === '_' ? '_' : undefined;
    if (mark) {
      const end = find(source, mark, i + mark.length);
      if (end > i + mark.length) {
        nodes.push({
          type: mark === '**' ? 'strong' : 'em',
          children: parseInline(source.slice(i + mark.length, end)),
        });
        i = end + mark.length;
        continue;
      }
    }
    if (char === '[') {
      const middle = find(source, '](', i + 1);
      const end = middle === -1 ? -1 : source.indexOf(')', middle);
      if (end !== -1) {
        const children = parseInline(source.slice(i + 1, middle));
        const href = safeHref(source.slice(middle + 2, end));
        // A refused address keeps its words and loses only the link.
        if (href) nodes.push({ type: 'link', href, children });
        else nodes.push(...children);
        i = end + 1;
        continue;
      }
    }
    pushText(char);
    i += 1;
  }
  return nodes;
}

export function parseRichText(source: string): Block[] {
  return source
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk): Block => {
      const lines = chunk.split('\n').map((line) => line.trim());
      if (/^-{3,}$/.test(chunk)) return { type: 'rule' };
      if (lines.length === 1 && chunk.startsWith('## ')) {
        return { type: 'heading', children: parseInline(chunk.slice(3)) };
      }
      if (lines.every((line) => line.startsWith('- '))) {
        return { type: 'list', items: lines.map((line) => parseInline(line.slice(2))) };
      }
      if (lines.every((line) => line.startsWith('>'))) {
        return {
          type: 'quote',
          children: parseInline(lines.map((line) => line.replace(/^>\s?/, '')).join('\n')),
        };
      }
      return { type: 'paragraph', children: parseInline(lines.join('\n')) };
    });
}

/* -------------------------------------------------------------------------- *
 * Plain text
 * -------------------------------------------------------------------------- */

function inlineText(nodes: Inline[]): string {
  return nodes
    .map((node) => {
      if (node.type === 'text') return node.text;
      return node.type === 'break' ? ' ' : inlineText(node.children);
    })
    .join('');
}

/** The words alone — for a word count, or a sentence to introduce the text with. */
export function plainText(source: string): string {
  return parseRichText(source)
    .map((block) => {
      if (block.type === 'rule') return '';
      return block.type === 'list'
        ? block.items.map(inlineText).join(' ')
        : inlineText(block.children);
    })
    .filter(Boolean)
    .join(' ');
}

/** The opening of the text, cut on a word. */
export function teaser(source: string, max = 160): string {
  const text = plainText(source).replace(/\s+/g, ' ').trim();
  if (text.length <= max) return text;
  return `${text.slice(0, max).replace(/\s+\S*$/, '')}…`;
}

const WORDS_PER_MINUTE = 200;

/** "3 min de lecture" — an avis has its own column for it, a section does not. */
export function readingTime(source: string): string {
  const words = plainText(source).split(/\s+/).filter(Boolean).length;
  return `${Math.max(1, Math.round(words / WORDS_PER_MINUTE))} min de lecture`;
}

/* -------------------------------------------------------------------------- *
 * Tree → DOM, and DOM → Markdown: the editor's round trip
 * -------------------------------------------------------------------------- */

function inlineNodes(nodes: Inline[], doc: Document): Node[] {
  return nodes.map((node) => {
    if (node.type === 'text') return doc.createTextNode(node.text);
    if (node.type === 'break') return doc.createElement('br');
    const element = doc.createElement(node.type === 'link' ? 'a' : node.type);
    if (node.type === 'link') element.setAttribute('href', node.href);
    element.append(...inlineNodes(node.children, doc));
    return element;
  });
}

const BLOCK_TAG = { paragraph: 'p', heading: 'h2', quote: 'blockquote' } as const;

export function richTextNodes(blocks: Block[], doc: Document = document): Node[] {
  return blocks.map((block) => {
    if (block.type === 'rule') return doc.createElement('hr');
    if (block.type === 'list') {
      const list = doc.createElement('ul');
      for (const item of block.items) {
        const entry = doc.createElement('li');
        entry.append(...inlineNodes(item, doc));
        list.append(entry);
      }
      return list;
    }
    const element = doc.createElement(BLOCK_TAG[block.type]);
    element.append(...inlineNodes(block.children, doc));
    return element;
  });
}

const BLOCKS = new Set([
  'P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'HR',
]);

const isElement = (node: Node): node is Element => node.nodeType === 1;
const isBlock = (node: Node) => isElement(node) && BLOCKS.has(node.tagName);

/** The characters of an address that this file's own parser would trip on. */
function hrefText(href: string): string {
  return href.replace(
    /[\\()[\]_*\s]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`,
  );
}

/**
 * The no-break spaces the browser inserts while someone types around formatting.
 * The ones French punctuation and figures ask for are deliberate, and stay.
 */
const TYPED_NBSP = /(?<![«\d])\u00a0(?![?!:;»%€\d])/g;

type Marks = { strong?: boolean; em?: boolean; link?: boolean };

function inlineMarkdown(nodes: Iterable<Node>, dialect: Dialect, marks: Marks = {}): string {
  let out = '';
  for (const node of nodes) {
    if (node.nodeType === 3) {
      out += (node.textContent ?? '')
        .replace(/[\n\t\r]+/g, ' ')
        .replace(TYPED_NBSP, ' ')
        .replace(dialect.special, '\\$&');
      continue;
    }
    if (!isElement(node)) continue;
    const tag = node.tagName;
    if (tag === 'BR') {
      out += '\n';
      continue;
    }

    const mark =
      tag === 'B' || tag === 'STRONG' ? 'strong' : tag === 'I' || tag === 'EM' ? 'em' : undefined;
    if (mark && !marks[mark]) {
      const inner = inlineMarkdown(node.childNodes, dialect, { ...marks, [mark]: true });
      const wrap = mark === 'strong' ? '**' : dialect.em;
      out += inner.trim() ? `${wrap}${inner}${wrap}` : inner;
      continue;
    }

    const href = tag === 'A' && !marks.link && safeHref(node.getAttribute('href') ?? '');
    if (href) {
      const inner = inlineMarkdown(node.childNodes, dialect, { ...marks, link: true });
      out += inner.trim() ? `[${inner}](${hrefText(href)})` : inner;
      continue;
    }
    out += inlineMarkdown(node.childNodes, dialect, marks);
  }
  return out;
}

/** One block's lines, trimmed, none of them blank — a blank one would split it. */
function lines(nodes: Iterable<Node>, dialect: Dialect): string[] {
  return inlineMarkdown(nodes, dialect)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

/** A line of prose that happens to start like a block. */
/**
 * How a text is written down. The critique has its own way (`critique.ts`), older
 * than this one.
 */
export interface Dialect {
  em: string;
  /** What would read as markup and must be escaped. */
  special: RegExp;
  /** What would turn a line of text into another kind of block. */
  opening: RegExp;
  lineBreak: string;
}

const RICH: Dialect = {
  em: '_',
  special: /[\\*_[\]]/g,
  opening: /^(?=[#>-])/,
  lineBreak: '\n',
};

/**
 * What the editor holds → what gets saved.
 *
 * Browsers disagree on what `contentEditable` produces — `<div>` or `<p>`, a
 * list inside a paragraph, a paragraph inside a quote — so this reads structure
 * rather than expecting one. Unknown elements keep their text.
 */
export function domToRichText(root: Node, dialect: Dialect = RICH): string {
  const blocks: string[] = [];

  function walk(nodes: Node[]) {
    let loose: Node[] = [];
    const flush = () => {
      const text = lines(loose, dialect)
        .map((line) => line.replace(dialect.opening, '\\'))
        .join(dialect.lineBreak);
      if (text) blocks.push(text);
      loose = [];
    };

    for (const node of nodes) {
      if (!isElement(node) || !isBlock(node)) {
        loose.push(node);
        continue;
      }
      flush();

      if (node.tagName === 'HR') {
        blocks.push('---');
      } else if (node.tagName === 'UL' || node.tagName === 'OL') {
        const items = [...node.querySelectorAll('li')]
          .map((item) =>
            // A nested list's items are listed on their own, not inside their parent.
            lines(
              [...item.childNodes].filter((child) => !/^[UO]L$/.test(child.nodeName)),
              dialect,
            ).join(' '),
          )
          .filter(Boolean);
        if (items.length) blocks.push(items.map((item) => `- ${item}`).join('\n'));
      } else if (node.tagName === 'BLOCKQUOTE') {
        const inner = [...node.childNodes].some(isBlock)
          ? [...node.childNodes].flatMap((child) => lines(isBlock(child) ? child.childNodes : [child], dialect))
          : lines(node.childNodes, dialect);
        if (inner.length) blocks.push(inner.map((line) => `> ${line}`).join(dialect.lineBreak));
      } else if (/^H\d$/.test(node.tagName)) {
        const text = lines(node.childNodes, dialect).join(' ');
        if (text) blocks.push(`## ${text}`);
      } else {
        walk([...node.childNodes]);
      }
    }
    flush();
  }

  walk([...root.childNodes]);
  return blocks.join('\n\n');
}
