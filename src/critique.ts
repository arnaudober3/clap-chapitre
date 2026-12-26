/**
 * The critique's own way of writing a text down, older than the rich text of the
 * two other sections: italic is `*`, a lone line break is a space, and there are
 * neither lists nor links. Everything written since the site opened is stored
 * this way, so it is read and written back as is rather than converted.
 *
 * Blocks: `## `, `> `, `---`, paragraphs. Marks: `*`, `**`, `***`. A backslash
 * keeps a mark literal; two spaces before a line break make it a real one.
 */
import { domToRichText, type Block, type Dialect, type Inline } from './richtext';

const DIALECT: Dialect = {
  em: '*',
  special: /\*|\\(?=[*\\#>-])/g,
  opening: /^(?=## |> |-{3,}$)/,
  lineBreak: '  \n',
};

/** The index of the run of stars that closes one of `size`, or -1. */
function closing(source: string, size: 1 | 2 | 3, from: number): number {
  let i = from;
  while (i < source.length) {
    if (source[i] === '\\') {
      i += 2;
      continue;
    }
    if (source[i] !== '*') {
      i += 1;
      continue;
    }
    const run = /^\*+/.exec(source.slice(i))?.[0].length ?? 1;
    // Two marks that end together make a run of three, of which the inner one —
    // looked for first — takes the head.
    if (run === size || run >= 3) return i;
    const inner = closing(source, run as 1 | 2, i + run);
    i = inner === -1 ? i + run : inner + run;
  }
  return -1;
}

function parseInline(source: string): Inline[] {
  const nodes: Inline[] = [];
  const pushText = (text: string) => {
    const last = nodes[nodes.length - 1];
    if (last?.type === 'text') last.text += text;
    else nodes.push({ type: 'text', text });
  };

  let i = 0;
  while (i < source.length) {
    const rest = source.slice(i);
    if (/^\\[*\\#>-]/.test(rest)) {
      pushText(source[i + 1]);
      i += 2;
      continue;
    }
    const lineBreak = /^( *)\n/.exec(rest);
    if (lineBreak) {
      if (lineBreak[1].length >= 2) nodes.push({ type: 'break' });
      else pushText(' ');
      i += lineBreak[0].length;
      continue;
    }
    if (source[i] === '*') {
      const run = Math.min(3, /^\*+/.exec(rest)?.[0].length ?? 1);
      // Three stars open both marks, closed together or one after the other.
      const size = ([3, 2, 1] as const).find(
        (mark) => mark <= run && (run !== 2 || mark === 2) && closing(source, mark, i + mark) > i + mark,
      );
      if (!size) {
        pushText('*'.repeat(run));
        i += run;
        continue;
      }
      const end = closing(source, size, i + size);
      const children = parseInline(source.slice(i + size, end));
      if (size === 3) nodes.push({ type: 'strong', children: [{ type: 'em', children }] });
      else nodes.push({ type: size === 2 ? 'strong' : 'em', children });
      i = end + size;
      continue;
    }
    pushText(source[i]);
    i += 1;
  }
  return nodes;
}

export function parseCritique(source: string): Block[] {
  return source
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk): Block => {
      if (/^-{3,}$/.test(chunk)) return { type: 'rule' };
      if (chunk.startsWith('## ') && !chunk.includes('\n')) {
        return { type: 'heading', children: parseInline(chunk.slice(3)) };
      }
      if (chunk.startsWith('> ')) {
        const text = chunk
          .split('\n')
          .map((line) => line.replace(/^> /, ''))
          .join('\n');
        return { type: 'quote', children: parseInline(text) };
      }
      return { type: 'paragraph', children: parseInline(chunk) };
    });
}

export function domToCritique(root: Node): string {
  return domToRichText(root, DIALECT);
}
