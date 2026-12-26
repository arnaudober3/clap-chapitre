import type { PublishedArticle } from '../../../shared/content';
import { factsLine } from '../../format';
import { MEDIUM_LABEL } from '../../media';
import { accrocheOf } from '../../sections';
import ArticleLink from './ArticleLink';
import Cover from './Cover';
import styles from './site.module.css';

export interface ReviewCardProps {
  item: PublishedArticle;
  /**
   * What the card adds to the title and the Accroche: its medium where media are
   * mixed, its facts ("Drame · 1 h 47 · 2025") on the page of a single medium.
   */
  detail: 'medium' | 'facts';
  /** 3 under a section's own heading. */
  headingLevel?: 2 | 3;
}

/** One avis as a poster card, linking to its page. */
export default function ReviewCard({ item, detail, headingLevel = 2 }: ReviewCardProps) {
  const Heading = `h${headingLevel}` as 'h2' | 'h3';
  return (
    <ArticleLink article={item} className={styles.card} data-testid="review-card">
      <Cover cover={item.cover} />
      {detail === 'medium' && (
        <span className={`${styles.small} ${styles.med} ${styles.cardMedium}`}>
          {MEDIUM_LABEL[item.medium]}
        </span>
      )}
      <Heading className={styles.cardTitle}>{item.title}</Heading>
      <p className={styles.cardText}>{accrocheOf(item)}</p>
      {detail === 'facts' && item.genreMeta && (
        <span className={styles.small}>{factsLine(item.genreMeta)}</span>
      )}
    </ArticleLink>
  );
}
