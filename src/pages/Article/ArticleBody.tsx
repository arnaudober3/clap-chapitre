import { Fragment } from 'react';
import type { Article } from '../../../shared/content';
import styles from './Article.module.css';

type Block = { type: 'text'; content: string } | { type: 'quote'; content: string } | { type: 'hr' };

type Segment =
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
function classify(paragraphs: string[]): Block[] {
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
function tokenize(text: string): Segment[] {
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

/** Render segments with inline styling (bold/italic). */
function renderSegments(segments: Segment[]) {
  return segments.map((seg, idx) => {
    if ('bold' in seg && 'italic' in seg) {
      return (
        <strong key={idx}>
          <em>{seg.text}</em>
        </strong>
      );
    }
    if ('bold' in seg) {
      return (
        <strong key={idx}>{seg.text}</strong>
      );
    }
    if ('italic' in seg) {
      return (
        <em key={idx}>{seg.text}</em>
      );
    }
    return seg.text;
  });
}

/** The blocks to render for an avis, falling back to excerpt if needed. */
function blocksOf(article: Article): Block[] {
  const fromBody = split(article.body ?? '');
  // The hero already shows the Accroche: only an excerpt that differs is worth it.
  const fallback = article.excerpt === article.hook ? '' : article.excerpt;
  const paragraphs = fromBody.length > 0 ? fromBody : split(fallback);
  return classify(paragraphs);
}

/**
 * The critique: its paragraphs, its pull quote mid-body, and the "Pour ceux
 * qui…" line that closes it. A missing `body` falls back to the `excerpt`; the
 * two others leave no trace when they were not written.
 */
export default function ArticleBody({ article }: { article: Article }) {
  const blocks = blocksOf(article);
  // Mid-body: after the 3rd block when long enough, else at the end.
  const quoteAfter = Math.min(3, blocks.length);

  return (
    <div className={styles.prose} data-testid="article-body">
      {blocks.map((block, index) => (
        <Fragment key={index}>
          {block.type === 'hr' && <hr />}
          {block.type === 'quote' && (
            <blockquote data-testid="article-inline-quote">
              {renderSegments(tokenize(block.content))}
            </blockquote>
          )}
          {block.type === 'text' && (
            <p data-testid="article-paragraph">{renderSegments(tokenize(block.content))}</p>
          )}
          {article.pullQuote && index + 1 === quoteAfter && (
            <blockquote data-testid="article-pull-quote">{article.pullQuote}</blockquote>
          )}
        </Fragment>
      ))}
      {article.forThoseWho && (
        <p className={styles.who} data-testid="article-for-those-who">
          {article.forThoseWho}
        </p>
      )}
    </div>
  );
}
