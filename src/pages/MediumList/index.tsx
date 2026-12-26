import { useArticlePages } from '../../api/content';
import {
  CardGrid,
  CardSkeletons,
  EmptyNote,
  ErrorNote,
  Loading,
  ReviewCard,
} from '../../components/ui';
import { MEDIUM_HEADING, MEDIUM_TO_SEGMENT } from '../../media';
import { Seo } from '../../seo/Seo';
import { breadcrumbSchema } from '../../seo/schema';
import { MEDIUM_SEO } from '../../seo/staticCopy';
import type { Medium } from '../../../shared/content';
import site from '../../components/ui/site.module.css';
import styles from './MediumList.module.css';

/** Two rows on a desktop, four on a phone. */
const PER_PAGE = 8;

/** Every avis of one medium, newest first: /films, /series, /livres, /docs. */
export default function MediumListPage({ medium }: { medium: Medium }) {
  const { data: items = [], status, reload, hasMore, moreStatus, more } = useArticlePages(
    medium,
    PER_PAGE,
  );
  const heading = MEDIUM_HEADING[medium];
  const path = `/${MEDIUM_TO_SEGMENT[medium]}`;
  const jsonLd = breadcrumbSchema([
    { name: 'Accueil', path: '/' },
    { name: heading, path },
  ]);

  return (
    <div data-testid="medium-list-page" data-medium={medium}>
      <Seo
        title={heading}
        description={MEDIUM_SEO[medium].description}
        path={path}
        jsonLd={jsonLd}
      />
      <div className={site.pagehead}>
        <h1 className={`${site.h1} ${site.mid}`}>{heading}</h1>
      </div>

      {status === 'loading' && (
        <Loading>
          <CardGrid>
            <CardSkeletons count={PER_PAGE} />
          </CardGrid>
        </Loading>
      )}
      {status === 'error' && <ErrorNote onRetry={reload} />}
      {status === 'ready' && items.length === 0 && <EmptyNote />}
      {status === 'ready' && items.length > 0 && (
        <>
          <CardGrid enter data-testid="avis-grid">
            {items.map((item) => (
              <ReviewCard key={item.id} item={item} detail="facts" />
            ))}
            {moreStatus === 'loading' && <CardSkeletons count={4} />}
          </CardGrid>
          {hasMore && moreStatus !== 'loading' && (
            <div className={styles.more}>
              {moreStatus === 'error' && (
                <p className={site.err} role="alert">
                  La suite n’a pas pu se charger.
                </p>
              )}
              <button type="button" className={`${site.btn} ${site.btnLine}`} onClick={more}>
                {moreStatus === 'error' ? 'Réessayer' : 'Afficher plus'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
