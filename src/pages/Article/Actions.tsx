import { useLike } from '../../api/useLike';
import { ShareMenu, SiteIcon } from '../../components/ui';
import { frNumber } from '../../format';
import { accrocheOf } from '../../sections';
import type { PublishedArticle } from '../../../shared/content';
import site from '../../components/ui/site.module.css';
import styles from './Article.module.css';

/** What a reader can do with an avis: the ♡ and "Partager", under its poster. */
export default function Actions({ article }: { article: PublishedArticle }) {
  const like = useLike('article', article.id, article.likes);

  return (
    <>
      <div className={styles.actions} data-testid="article-actions">
        <button
          type="button"
          className={like.liked ? `${site.quiet} ${styles.liked}` : site.quiet}
          aria-pressed={like.liked}
          aria-label={`J’aime, ${frNumber(like.likes)}`}
          onClick={like.toggle}
        >
          <SiteIcon name="heart" className={styles.heart} />
          {like.likes > 0 ? frNumber(like.likes) : 'J’aime'}
        </button>
        <ShareMenu
          title={article.title}
          excerpt={accrocheOf(article)}
          targetType="article"
          targetId={article.id}
        />
      </div>
      {like.failed && (
        <p className={`${site.err} ${styles.likeError}`} role="alert">
          Votre j’aime n’est pas passé. Réessayez.
        </p>
      )}
    </>
  );
}
