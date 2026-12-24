/**
 * The critique's text: blank-line paragraphs, `> ` quotes, `---`, and `*` for
 * emphasis — older than, and different from, the `_` of `richtext.ts`. Read by
 * the page (`ArticleBody`) and by the e-mail (`functions/_lib/email-body.ts`).
 */

export type CritiqueBlock =
  | { type: 'text'; content: string }
  | { type: 'quote'; content: string }
  | { type: 'hr' };

export type Segment =
  | { text: string }
  | { text: string; bold: true }
  | { text: string; italic: true }
  | { text: string; bold: true; italic: true };

/** Split a string into non-empty, trimmed paragraphs. */
function split(source: string): string[] {
  return source
    .split('\n\n')
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0);
}

/** Classify paragraphs into blocks (text, quote, hr). */
function classify(paragraphs: string[]): CritiqueBlock[] {
  return paragraphs.map((paragraph) => {
    if (/^-{3,}$/.test(paragraph)) {
      return { type: 'hr' };
    }
    if (paragraph.startsWith('> ')) {
      const lines = paragraph.split('\n').map(line => line.replace(/^> /, ''));
      return { type: 'quote', content: lines.join('\n') };
    }
    return { type: 'text', content: paragraph };
  });
}

/** Tokenize inline markdown (bold and italic). */
export function tokenize(text: string): Segment[] {
  const segments: Segment[] = [];
  let lastIndex = 0;
  // Test gras+italique *** FIRST, then gras **, then italique *
  const regex = /\*\*\*(.+?)\*\*\*|\*\*(.+?)\*\*|\*(.+?)\*/g;

  let match;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ text: text.slice(lastIndex, match.index) });
    }

    if (match[1]) {
      // Gras + italique
      segments.push({ text: match[1], bold: true, italic: true });
    } else if (match[2]) {
      // Gras
      segments.push({ text: match[2], bold: true });
    } else {
      // Italique
      segments.push({ text: match[3], italic: true });
    }

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    segments.push({ text: text.slice(lastIndex) });
  }

  return segments.length > 0 ? segments : [{ text }];
}

export function critiqueBlocks(source: string): CritiqueBlock[] {
  return classify(split(source));
}
