import { Fragment } from 'react';
import { parseCritique } from '../../critique';
import { BlockView } from './RichText';
import type { Article } from '../../../shared/content';
import styles from './Article.module.css';

/**
 * What the critique's column renders: the body when there is one, the excerpt
 * otherwise — unless it is the Accroche the page already opens on.
 */
function sourceOf(article: Article): string {
  if (article.body?.trim()) return article.body;
  return article.excerpt === article.hook ? '' : article.excerpt;
}

/**
 * The critique: its text, the pull quote slipped in after the third block, and
 * "pour ceux qui…" to close.
 */
export default function ArticleBody({ article }: { article: Article }) {
  const blocks = parseCritique(sourceOf(article));
  const quoteAfter = Math.min(3, blocks.length);

  return (
    <div className={styles.prose} data-testid="article-body">
      {blocks.map((block, index) => (
        <Fragment key={index}>
          <BlockView block={block} />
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
