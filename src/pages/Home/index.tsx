import { useRef } from 'react';
import { useFeed } from '../../api/content';
import {
  ArticleLink,
  CardGrid,
  CardSkeletons,
  Cover,
  CoverSkeleton,
  EmptyNote,
  ErrorNote,
  Loading,
  ReviewCard,
  Skeleton,
} from '../../components/ui';
import { MEDIUM_LABEL } from '../../media';
import { accrocheOf } from '../../sections';
import { Seo } from '../../seo/Seo';
import { DEFAULT_TITLE } from '../../seo/constants';
import { HOME_DESCRIPTION } from '../../seo/staticCopy';
import type { PublishedArticle } from '../../../shared/content';
import site from '../../components/ui/site.module.css';
import styles from './Home.module.css';

/** The latest article, and the four before it. */
const LIMIT = 5;

/**
 * The home page: the newest avis of all four media, the first one large. Which
 * one that is is a layout decision — `/api/feed` only answers them in order.
 */
export default function HomePage() {
  const { data, status, reload } = useFeed(undefined, LIMIT);
  const [latest, ...recent] = data ?? [];

  return (
    <div data-testid="home-page">
      <Seo title={DEFAULT_TITLE} description={HOME_DESCRIPTION} path="/" />
      {status === 'loading' && <HomeSkeleton />}
      {status === 'error' && <ErrorNote onRetry={reload} />}
      {status === 'ready' && !latest && <EmptyNote home />}
      {status === 'ready' && latest && (
        <div className={site.enter}>
          <Latest article={latest} />
          {recent.length > 0 && (
            <section className={styles.recent}>
              <h2 className={site.h2}>Articles récents</h2>
              <CardGrid>
                {recent.map((item) => (
                  <ReviewCard key={item.id} item={item} detail="medium" headingLevel={3} />
                ))}
              </CardGrid>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

function Latest({ article }: { article: PublishedArticle }) {
  const poster = useRef<HTMLSpanElement>(null);
  return (
    <section className={site.hero} data-testid="home-hero">
      <Cover ref={poster} cover={article.cover} />
      <div className={site.heroText}>
        <p className={site.small}>
          <span className={site.med}>{MEDIUM_LABEL[article.medium]}</span> · {article.date}
        </p>
        <h1 className={site.h1}>{article.title}</h1>
        <p className={site.lead}>{accrocheOf(article)}</p>
        <ArticleLink article={article} poster={poster} className={site.btn}>
          Lire l’article
        </ArticleLink>
      </div>
    </section>
  );
}

function HomeSkeleton() {
  return (
    <Loading>
      <div className={site.hero}>
        <CoverSkeleton />
        <div className={site.heroText}>
          <Skeleton width="160px" height={14} />
          <Skeleton width="78%" height={58} />
          <Skeleton width="60%" height={24} />
          <Skeleton width="160px" height={44} style={{ borderRadius: 'var(--radius-pill)' }} />
        </div>
      </div>
      <section className={styles.recent}>
        <h2 className={site.h2}>Articles récents</h2>
        <CardGrid>
          <CardSkeletons count={4} medium />
        </CardGrid>
      </section>
    </Loading>
  );
}
